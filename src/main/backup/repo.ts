import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { extname, join } from 'path'
import { readNaisArchive, writeNaisArchive } from './archive'
import { legacyNais3ToBackupDatabase, LEGACY_BACKUP_TABLES } from './legacy'
import {
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  assertSceneAssetReferences,
  backupRowKey,
  BACKUP_SETTING_KEYS,
  parseBackupSettings,
  type BackupSettings,
  type BackupArchiveSource,
  type BackupDatabaseV1,
  type BackupFile,
  type BackupRow,
  type BackupSourceFile,
  type BackupTableName,
  type ImportOptions
} from './types'
import { getDb } from '../db'
import { getSetting, setSetting } from '../db/settings'
import { libraryRoot } from '../images/storage'
import { sceneEvents } from '../scenes/events'

const FILE_BACKED_TABLES = new Set<BackupTableName>([
  'vibe_images',
  'charref_images',
  'library_images'
])

type DbRow = Record<string, string | number | null | Buffer>

function encodeLegacyValue(value: DbRow[string]): unknown {
  if (Buffer.isBuffer(value)) return { __blob: value.toString('base64') }
  return value
}

function normalizedExtension(value: string): string {
  const extension = (value.startsWith('.') ? value : extname(value)).toLowerCase()
  return /^\.[a-z0-9]{1,10}$/.test(extension) ? extension : '.bin'
}

function captureWorkspaceSettings(): BackupSettings {
  return Object.fromEntries(
    BACKUP_SETTING_KEYS.map((key) => [key, getSetting(key)]).filter(
      ([, value]) => typeof value === 'string'
    )
  )
}

/** Preserve the original NAIS3 JSON export shape for older application versions. */
export function exportLegacyJson(): Record<string, unknown> {
  const db = getDb()
  const tables: Record<string, Record<string, unknown>[]> = {}
  for (const table of LEGACY_BACKUP_TABLES) {
    const rows = db.prepare(`SELECT * FROM ${table}`).all() as DbRow[]
    tables[table] = rows.map((row) => {
      const output: Record<string, unknown> = {}
      for (const [column, value] of Object.entries(row)) output[column] = encodeLegacyValue(value)
      if (FILE_BACKED_TABLES.has(table) && typeof row.file_path === 'string') {
        try {
          output.__image = readFileSync(row.file_path).toString('base64')
        } catch {
          output.__image = null
        }
      }
      return output
    })
  }
  return {
    _app: 'NAIS3',
    _version: 1,
    mainParams: getSetting('main_params') || null,
    workspaceSettings: captureWorkspaceSettings(),
    tables
  }
}

/**
 * Capture all portable workspace rows in one synchronous pass, so the snapshot is consistent.
 * File-backed rows keep only their source path; the files are streamed later by the writer.
 */
export function captureBackupSource(): BackupArchiveSource {
  const db = getDb()
  const tables: BackupArchiveSource['tables'] = {}
  const files: BackupSourceFile[] = []

  for (const table of BACKUP_TABLES) {
    const sourceRows = db.prepare(`SELECT * FROM ${table}`).all() as DbRow[]
    const rows: BackupRow[] = []
    for (const sourceRow of sourceRows) {
      const row = { ...sourceRow }
      if (FILE_BACKED_TABLES.has(table)) {
        if (typeof row.id !== 'number' || typeof row.file_path !== 'string') {
          throw new Error(`${table} contains an invalid file row`)
        }
        files.push({
          table,
          rowId: row.id,
          column: 'file_path',
          extension: normalizedExtension(row.file_path),
          sourcePath: row.file_path
        })
        row.file_path = ''
      }
      rows.push(row)
    }
    tables[table] = rows
  }

  assertSceneAssetReferences(tables)

  return {
    version: BACKUP_FORMAT_VERSION,
    includedTables: [...BACKUP_TABLES],
    tables,
    mainParams: getSetting('main_params') || null,
    workspaceSettings: captureWorkspaceSettings(),
    files
  }
}

/**
 * In-memory snapshot with every file read, for restoring without an archive round trip.
 * Rows whose source file is missing are skipped.
 */
export function captureBackupDatabase(): {
  database: BackupDatabaseV1
  skippedFiles: number
} {
  const source = captureBackupSource()
  const sources = new Map(source.files.map((file) => [`${file.table}:${file.rowId}`, file]))
  const files: BackupFile[] = []
  const tables: BackupDatabaseV1['tables'] = {}
  let skippedFiles = 0

  for (const table of source.includedTables) {
    tables[table] = (source.tables[table] ?? []).filter((row) => {
      const file = sources.get(`${table}:${row.id}`)
      if (!file) return true
      try {
        files.push({
          table,
          rowId: file.rowId,
          column: 'file_path',
          extension: file.extension,
          data: readFileSync(file.sourcePath)
        })
        return true
      } catch {
        skippedFiles++
        return false
      }
    })
  }

  assertSceneAssetReferences(tables)

  return { database: { ...source, tables, files }, skippedFiles }
}

/** Write a .nais archive of the workspace to `destination` (replaced only once it is complete). */
export async function exportNais(
  destination: string,
  appVersion: string
): Promise<{ skippedFiles: number }> {
  return writeNaisArchive(destination, captureBackupSource(), appVersion)
}

function tableColumns(table: BackupTableName): Set<string> {
  const rows = getDb().prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return new Set(rows.map((row) => row.name))
}

function validateRows(database: BackupDatabaseV1): Partial<Record<BackupTableName, BackupRow[]>> {
  if (database.version !== BACKUP_FORMAT_VERSION) {
    throw new Error(`Unsupported backup database version: ${database.version}`)
  }
  if (new Set(database.includedTables).size !== database.includedTables.length) {
    throw new Error('Backup database contains duplicate tables')
  }

  const result: Partial<Record<BackupTableName, BackupRow[]>> = {}
  for (const table of database.includedTables) {
    const rows = database.tables[table]
    if (!Array.isArray(rows)) throw new Error(`Backup database is missing table: ${table}`)
    const allowedColumns = tableColumns(table)
    result[table] = rows.map((sourceRow) => {
      const row: BackupRow = {}
      for (const [column, value] of Object.entries(sourceRow)) {
        if (!allowedColumns.has(column)) throw new Error(`Unknown ${table} column: ${column}`)
        if (
          value !== null &&
          typeof value !== 'string' &&
          typeof value !== 'number' &&
          !Buffer.isBuffer(value)
        ) {
          throw new Error(`Invalid ${table}.${column} value`)
        }
        row[column] = value
      }
      backupRowKey(table, row)
      return row
    })
  }
  return result
}

/**
 * Generation history (`images`) is not part of a backup, but `images.scene_id` references
 * `gen_scenes(id) ON DELETE SET NULL`. Scene+ uses a separate link table, which is cleared
 * when its presets cascade to scenes. Save those links separately for matching Scene+ rows.
 *
 * Deleting every scene and inserting it again would therefore null `scene_id` on every linked
 * history row and then write it back. Each history row carries its thumbnail, so that rewrote
 * most of the database twice and froze the window for a long time on a large history.
 * Instead, a scene the backup holds in recognisably the same form is overwritten in place, and
 * only the other scenes are deleted, which unlinks just their images.
 *
 * A scene is the same when the backup has a row with the same id and the same creation time.
 * A numeric id alone is not trusted, because a backup from another machine or an older state
 * can reuse an id for an unrelated scene; such images become unlinked (NULL) rather than
 * joining the wrong gallery. `created_at` is set once when the scene is created, never edited,
 * and travels in every backup, so it tells those scenes apart. Names are deliberately not
 * compared: renaming a scene or its preset after taking the backup must not unlink the scene's
 * own images. Scene covers and image counts are derived from `images.scene_id` by the scene
 * queries, so they stay consistent as well.
 */
function keptSceneIds(
  db: ReturnType<typeof getDb>,
  table: 'gen_scenes' | 'scene_plus_scenes',
  backupScenes: BackupRow[]
): Set<number> {
  const rows = db.prepare(`SELECT id, created_at FROM ${table}`).all() as {
    id: number
    created_at: string
  }[]
  const current = new Map(rows.map((row) => [row.id, row.created_at]))
  const kept = new Set<number>()
  for (const { id, created_at: createdAt } of backupScenes) {
    if (typeof id === 'number' && typeof createdAt === 'string' && current.get(id) === createdAt) {
      kept.add(id)
    }
  }
  return kept
}

/** Restore a validated snapshot, replacing only the tables declared by that format. */
export function restoreBackupDatabase(
  database: BackupDatabaseV1,
  options: ImportOptions = {}
): { imported: number } {
  const tables = validateRows(database)
  const workspaceSettings = parseBackupSettings(database.workspaceSettings)
  const fileMap = new Map(
    database.files.map((file) => [`${file.table}:${file.rowId}:${file.column}`, file])
  )
  const importRoot = join(libraryRoot(), '_imported', randomUUID())
  let wroteFiles = false

  try {
    for (const table of database.includedTables) {
      if (!FILE_BACKED_TABLES.has(table)) continue
      for (const row of tables[table] ?? []) {
        const file = fileMap.get(`${table}:${row.id}:file_path`)
        if (!file) throw new Error(`Backup is missing the file for ${table} row ${row.id}`)
        const destination = join(
          importRoot,
          `${table}_${row.id}${normalizedExtension(file.extension)}`
        )
        mkdirSync(importRoot, { recursive: true })
        writeFileSync(destination, file.data, { flag: 'wx' })
        row.file_path = destination
        wroteFiles = true
      }
    }

    // After the files, so a backup with a missing file is rejected without a snapshot; a
    // failing hook still removes the files written above.
    options.beforeReplace?.()
    let imported = 0
    const db = getDb()
    const included = new Set(database.includedTables)
    let replacedSceneIds: number[] = []
    const transaction = db.transaction(() => {
      const keptScenes = included.has('gen_scenes')
        ? keptSceneIds(db, 'gen_scenes', tables.gen_scenes ?? [])
        : new Set<number>()
      const keptPlusScenes = included.has('scene_plus_scenes')
        ? keptSceneIds(db, 'scene_plus_scenes', tables.scene_plus_scenes ?? [])
        : new Set<number>()
      const plusLinks = keptPlusScenes.size
        ? (db.prepare('SELECT scene_id, image_id FROM scene_plus_images').all() as {
            scene_id: number
            image_id: number
          }[])
        : []
      for (const table of [...BACKUP_TABLES].reverse()) {
        if (!included.has(table)) continue
        if (table === 'gen_scenes') {
          const ids = db.prepare('SELECT id FROM gen_scenes').pluck().all() as number[]
          replacedSceneIds = ids.filter((id) => !keptScenes.has(id))
          const remove = db.prepare('DELETE FROM gen_scenes WHERE id = ?')
          for (const id of replacedSceneIds) remove.run(id)
        } else {
          db.prepare(`DELETE FROM ${table}`).run()
        }
      }
      const sceneColumns = included.has('gen_scenes')
        ? [...tableColumns('gen_scenes')].filter((column) => column !== 'id')
        : []
      for (const table of BACKUP_TABLES) {
        if (!included.has(table)) continue
        for (const row of tables[table] ?? []) {
          const columns = Object.keys(row)
          if (columns.length === 0) throw new Error(`${table} contains an empty row`)
          const placeholders = columns.map(() => '?').join(', ')
          let sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`
          // Overwrite a kept scene in place. Columns the backup lacks take their defaults
          // through `excluded`, exactly as a fresh insert would; each id is overwritten once,
          // so a duplicate row in the backup still fails on the primary key.
          if (table === 'gen_scenes' && keptScenes.delete(row.id as number)) {
            const assignments = sceneColumns.map((column) => `${column} = excluded.${column}`)
            sql += ` ON CONFLICT(id) DO UPDATE SET ${assignments.join(', ')}`
          }
          db.prepare(sql).run(...columns.map((column) => row[column]))
          imported++
        }
      }
      if (plusLinks.length) {
        const relink = db.prepare(
          'INSERT INTO scene_plus_images (scene_id, image_id) VALUES (?, ?)'
        )
        for (const link of plusLinks) {
          if (keptPlusScenes.has(link.scene_id)) relink.run(link.scene_id, link.image_id)
        }
      }
      if (typeof database.mainParams === 'string') {
        setSetting('main_params', database.mainParams)
      }
      for (const key of BACKUP_SETTING_KEYS) {
        const value = workspaceSettings[key]
        if (value !== undefined) setSetting(key, value)
      }
    })
    transaction()
    if (replacedSceneIds.length > 0) sceneEvents.emit('deleted', replacedSceneIds)
    return { imported }
  } catch (error) {
    if (wroteFiles && existsSync(importRoot)) {
      rmSync(importRoot, { recursive: true, force: true })
    }
    throw error
  }
}

export async function importNais(
  input: Buffer,
  options: ImportOptions = {}
): Promise<{ imported: number }> {
  return restoreBackupDatabase(await readNaisArchive(input), options)
}

export function importLegacyJson(
  data: Record<string, unknown>,
  options: ImportOptions = {}
): {
  imported: number
  skippedFiles: number
} {
  const { database, skippedFiles } = legacyNais3ToBackupDatabase(data)
  return { ...restoreBackupDatabase(database, options), skippedFiles }
}

// Compatibility exports for existing main-process call sites.
export const exportAll = exportLegacyJson
export function importAll(data: Record<string, unknown>): { imported: number } {
  return importLegacyJson(data)
}
