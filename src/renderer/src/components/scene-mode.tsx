import {
  CalendarPlus,
  CalendarX,
  ChevronDown,
  Copy,
  FileDown,
  FileUp,
  FolderArchive,
  FolderOpen,
  ImageOff,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  SlidersHorizontal,
  Square,
  Trash2,
  UserPlus,
  UserRound,
  UsersRound
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Scene, SceneCast } from '@shared/types'
import { CARD_ASPECT, RESOLUTIONS, imageUrl, thumbnailFallback } from '../lib/constants'
import { useT } from '../lib/i18n'
import { useGenerationStore } from '../stores/generation-store'
import { loadCasts, useScenesStore } from '../stores/scenes-store'
import { useScenePlusStore } from '../stores/scene-plus-store'
import { useResolutionsStore } from '../stores/resolutions-store'
import { askConfirm, askText } from '../stores/dialog-store'
import { toast } from '../stores/toast-store'
import { cn } from '../lib/utils'
import { ReserveCount } from './reserve-count'
import { SceneCardFrame } from './scene-card-frame'
import { SortableSceneGrid } from './sortable-scene-grid'
import { SceneCastDialog } from './scene-cast-dialog'
import { SceneAdditionDialog } from './scene-addition-dialog'
import { SceneDetail } from './scene-detail'
import { SortableList, SortableRow } from './sortable-list'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

const PLUS_CAST_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#06b6d4']

export function SceneMode(): React.JSX.Element {
  const scenes = useScenesStore((s) => s.scenes)
  const selectedId = useScenesStore((s) => s.selectedId)
  const loadPresets = useScenesStore((s) => s.loadPresets)
  const loadAdditionsEnabled = useScenesStore((s) => s.loadAdditionsEnabled)

  useEffect(() => {
    void loadPresets()
    void loadAdditionsEnabled()
    void loadCasts() // 출연 목록 복원 (1회)
  }, [loadPresets, loadAdditionsEnabled])

  const selected = scenes.find((s) => s.id === selectedId) ?? null
  if (selected) return <SceneDetail scene={selected} />
  return <SceneGrid />
}

/** NAIS2식 프리셋 드롭다운 — 현재 프리셋 표시 + 전환/추가/이름변경/삭제 */
export function PresetDropdown({
  mode = 'scene'
}: {
  mode?: 'scene' | 'scene-plus'
}): React.JSX.Element {
  const scenePresets = useScenesStore((s) => s.presets)
  const sceneActivePresetId = useScenesStore((s) => s.activePresetId)
  const sceneSetActivePreset = useScenesStore((s) => s.setActivePreset)
  const sceneCreatePreset = useScenesStore((s) => s.createPreset)
  const sceneRenamePreset = useScenesStore((s) => s.renamePreset)
  const sceneDeletePreset = useScenesStore((s) => s.deletePreset)
  const sceneReorderPresets = useScenesStore((s) => s.reorderPresets)
  const plusPresets = useScenePlusStore((s) => s.presets)
  const plusActivePresetId = useScenePlusStore((s) => s.activePresetId)
  const plusSelectPreset = useScenePlusStore((s) => s.selectPreset)
  const plusCreatePreset = useScenePlusStore((s) => s.createPreset)
  const plusUpdatePreset = useScenePlusStore((s) => s.updatePreset)
  const plusDeletePreset = useScenePlusStore((s) => s.deletePreset)
  const plusReorderPresets = useScenePlusStore((s) => s.reorderPresets)
  const isPlus = mode === 'scene-plus'
  const presets = isPlus ? plusPresets : scenePresets
  const activePresetId = isPlus ? plusActivePresetId : sceneActivePresetId
  const setActivePreset = (id: number): void => {
    if (isPlus) void plusSelectPreset(id)
    else void sceneSetActivePreset(id)
  }
  const createPreset = (name: string): void => {
    if (isPlus) void plusCreatePreset(name)
    else void sceneCreatePreset(name)
  }
  const renamePreset = (id: number, name: string): void => {
    if (isPlus) void plusUpdatePreset(id, { name })
    else void sceneRenamePreset(id, name)
  }
  const deletePreset = (id: number): void => {
    if (isPlus) void plusDeletePreset(id)
    else void sceneDeletePreset(id)
  }
  const reorderPresets = (ids: number[]): void => {
    if (isPlus) void plusReorderPresets(ids)
    else void sceneReorderPresets(ids)
  }
  const [open, setOpen] = useState(false)
  const t = useT()

  const active = presets.find((p) => p.id === activePresetId)

  // 프리셋 선택 + 닫기 — 닫기를 먼저 (선택의 store 재렌더가 끼어들기 전에 확정) (B9)
  const choose = (id: number): void => {
    setOpen(false)
    void setActivePreset(id)
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="flex h-8 min-w-52 items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 text-[13px] font-medium hover:bg-surface-2">
            <span className="min-w-0 flex-1 truncate text-left">
              {active?.name ?? t('ui.preset')}
            </span>
            <ChevronDown size={14} className="shrink-0 text-muted" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1">
          <div className="max-h-64 overflow-y-auto overflow-x-hidden no-scrollbar">
            {/* 드래그로 순서 변경 */}
            <SortableList
              ids={presets.map((p) => p.id)}
              onReorder={(ids) => void reorderPresets(ids)}
            >
              {presets.map((p) => (
                <SortableRow
                  key={p.id}
                  id={p.id}
                  className="group gap-1"
                  onTap={() => choose(p.id)}
                >
                  <div
                    className={cn(
                      'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px]',
                      p.id === activePresetId && 'font-semibold text-accent-ink'
                    )}
                  >
                    <span className="truncate">{p.name}</span>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 rounded p-1 text-faint opacity-0 outline-none hover:text-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent/40 group-hover:opacity-100"
                    onClick={async () => {
                      setOpen(false)
                      const name = await askText(t('ui.presetName'), p.name)
                      if (name) void renamePreset(p.id, name)
                    }}
                    title={t('ui.rename')}
                    aria-label={t('ui.rename')}
                  >
                    <Pencil size={12} />
                  </button>
                  {presets.length > 1 && (
                    <button
                      type="button"
                      className="shrink-0 rounded p-1 text-faint opacity-0 outline-none hover:text-danger-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent/40 group-hover:opacity-100"
                      onClick={async () => {
                        setOpen(false)
                        if (
                          await askConfirm(t('ui.deletePreset'), {
                            message: t('ui.deletesTheValuePresetAndAllScenesInIt', p.name),
                            confirmLabel: t('ui.delete'),
                            danger: true
                          })
                        )
                          void deletePreset(p.id)
                      }}
                      title={t('ui.delete')}
                      aria-label={t('ui.delete')}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-accent-ink hover:bg-surface-2"
            onClick={async () => {
              setOpen(false)
              const name = await askText(t('ui.newPresetName'), t('ui.newPreset'))
              if (name) void createPreset(name)
            }}
          >
            <Plus size={14} /> {t('ui.newPreset')}
          </button>
        </PopoverContent>
      </Popover>
    </>
  )
}

/**
 * 출연 셀렉터 — 예약(+)이 어느 출연으로 기록될지 선택.
 * "사이드바 설정" = 기본 동작 (지금까지와 동일), 출연 선택 시 그 구성으로 예약/생성.
 */
export function CastSelector({
  mode = 'scene'
}: {
  mode?: 'scene' | 'scene-plus'
}): React.JSX.Element {
  const sceneCasts = useScenesStore((s) => s.casts)
  const sceneGroups = useScenesStore((s) => s.groups)
  const sceneActiveCastId = useScenesStore((s) => s.activeCastId)
  const activeGroupId = useScenesStore((s) => s.activeGroupId)
  const sceneSetActiveCast = useScenesStore((s) => s.setActiveCast)
  const setActiveGroup = useScenesStore((s) => s.setActiveGroup)
  const sceneRemoveCast = useScenesStore((s) => s.removeCast)
  const sceneReorderCasts = useScenesStore((s) => s.reorderCasts)
  const plusCasts = useScenePlusStore((s) => s.casts)
  const plusActiveCastId = useScenePlusStore((s) => s.activeCastId)
  const plusSetActiveCast = useScenePlusStore((s) => s.setActiveCast)
  const plusDeleteCast = useScenePlusStore((s) => s.deleteCast)
  const plusReorderCasts = useScenePlusStore((s) => s.reorderCasts)
  const plusGroups = useScenePlusStore((s) => s.groups)
  const plusActiveGroupId = useScenePlusStore((s) => s.activeGroupId)
  const plusSetActiveGroup = useScenePlusStore((s) => s.setActiveGroup)
  const isPlus = mode === 'scene-plus'
  const casts: SceneCast[] = isPlus
    ? plusCasts.map((cast, index) => ({
        id: String(cast.id),
        name: cast.name,
        color: PLUS_CAST_COLORS[index % PLUS_CAST_COLORS.length],
        characterIds: cast.characterPromptId == null ? [] : [cast.characterPromptId],
        charRefIds: cast.charRefIds,
        vibeIds: cast.vibeIds
      }))
    : sceneCasts
  const groups = isPlus
    ? plusGroups.map((group) => ({
        id: String(group.id),
        name: group.name,
        castIds: group.castIds.map(String)
      }))
    : sceneGroups
  const activeCastId = isPlus ? String(plusActiveCastId ?? '') : sceneActiveCastId
  const resolvedActiveGroupId = isPlus ? String(plusActiveGroupId ?? '') : activeGroupId
  const setActiveCast = (id: string): void => {
    if (isPlus) plusSetActiveCast(id ? Number(id) : null)
    else sceneSetActiveCast(id)
  }
  const selectActiveGroup = (id: string): void => {
    if (isPlus) plusSetActiveGroup(id ? Number(id) : null)
    else setActiveGroup(id)
  }
  const removeCast = (id: string): void => {
    if (isPlus) void plusDeleteCast(Number(id))
    else sceneRemoveCast(id)
  }
  const reorderCasts = (ids: string[]): void => {
    if (isPlus) void plusReorderCasts(ids.map(Number))
    else sceneReorderCasts(ids)
  }
  const [open, setOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const t = useT()

  const active = casts.find((c) => c.id === activeCastId)
  const activeGroup = groups.find((g) => g.id === resolvedActiveGroupId)
  const validGroupCount =
    activeGroup?.castIds.filter((id) => casts.some((c) => c.id === id)).length ?? 0
  const label = activeGroup
    ? `${activeGroup.name || t('ui.unnamed')} (${validGroupCount})`
    : active
      ? active.name || t('ui.unnamed')
      : t('ui.sidebarSettings')

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            className={cn(
              'flex h-8 max-w-44 items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium',
              !active && !activeGroup && 'border-line bg-paper text-muted hover:bg-surface-2',
              activeGroup && 'border-accent/60 bg-accent/10 text-accent'
            )}
            style={
              active && !activeGroup
                ? {
                    borderColor: `${active.color}80`,
                    backgroundColor: `${active.color}1f`,
                    color: active.color
                  }
                : undefined
            }
            title={
              activeGroup
                ? t('ui.groupQueuesEachCast', validGroupCount)
                : t('ui.castQueueWillBeRecordedWithThisCast')
            }
          >
            <UsersRound size={13} className="shrink-0" />
            <span className="min-w-0 truncate">{label}</span>
            <ChevronDown size={13} className="shrink-0 opacity-60" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-1">
          <button
            className={cn(
              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-2',
              !active && !activeGroup && 'font-semibold text-accent-ink'
            )}
            onClick={() => {
              setActiveCast('')
              setOpen(false)
            }}
          >
            <span className="size-2.5 shrink-0 rounded-full bg-danger" />
            {t('ui.sidebarSettings')}
          </button>
          <div className="max-h-64 overflow-y-auto overflow-x-hidden no-scrollbar">
            <SortableList ids={casts.map((c) => c.id)} onReorder={reorderCasts}>
              {casts.map((c) => (
                <SortableRow
                  key={c.id}
                  id={c.id}
                  className="group gap-1"
                  onTap={() => {
                    setActiveCast(c.id)
                    setOpen(false)
                  }}
                >
                  <div
                    className={cn(
                      'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px]',
                      c.id === activeCastId && 'font-semibold text-accent-ink'
                    )}
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="min-w-0 flex-1 truncate">{c.name || t('ui.unnamed')}</span>
                    <span className="flex shrink-0 items-center gap-0.5 font-mono text-[10px] text-faint">
                      {c.characterIds.length > 0 && (
                        <>
                          <UserRound size={10} aria-hidden />
                          {c.characterIds.length}
                        </>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 rounded p-1 text-faint opacity-0 outline-none hover:text-danger-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent/40 group-hover:opacity-100"
                    onClick={async () => {
                      setOpen(false)
                      if (
                        await askConfirm(t('ui.deleteCast'), {
                          message: t(
                            'ui.deletesTheValueCastItsRemainingQueuedImagesWillBeExcludedFromRuns',
                            c.name || t('ui.unnamed')
                          ),
                          confirmLabel: t('ui.delete'),
                          danger: true
                        })
                      )
                        removeCast(c.id)
                    }}
                    title={t('ui.deleteCast')}
                    aria-label={t('ui.deleteCast')}
                  >
                    <Trash2 size={12} />
                  </button>
                </SortableRow>
              ))}
            </SortableList>
            {groups.length > 0 && (
              <>
                <div className="my-1 h-px bg-line" />
                <p className="px-2 py-1 text-[10px] font-semibold text-faint">
                  {t('ui.castGroups')}
                </p>
                {groups.map((g) => {
                  const count = g.castIds.filter((id) => casts.some((c) => c.id === id)).length
                  return (
                    <button
                      key={g.id}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-2',
                        g.id === resolvedActiveGroupId && 'font-semibold text-accent'
                      )}
                      disabled={count === 0}
                      onClick={() => {
                        selectActiveGroup(g.id)
                        setOpen(false)
                      }}
                    >
                      <UsersRound size={13} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{g.name || t('ui.unnamed')}</span>
                      <span className="shrink-0 text-[10px] text-faint">{count}명</span>
                    </button>
                  )
                })}
              </>
            )}
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-accent-ink hover:bg-surface-2"
            onClick={() => {
              setOpen(false)
              setTimeout(() => setManageOpen(true), 0) // 팝오버 dismiss 레이스 회피
            }}
          >
            <SlidersHorizontal size={13} /> {t('ui.manageCasts')}
          </button>
        </PopoverContent>
      </Popover>
      {manageOpen && <SceneCastDialog mode={mode} onClose={() => setManageOpen(false)} />}
    </>
  )
}

/** 아이콘 버튼 + 툴팁 */
function IconBtn({
  icon,
  tip,
  active,
  onClick
}: {
  icon: React.ReactNode
  tip: string
  active?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          aria-label={tip}
          aria-pressed={active === undefined ? undefined : active}
          className={cn(
            'grid size-8 place-items-center rounded-md transition-colors',
            active ? 'bg-accent text-on-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'
          )}
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

// 씬 그리드 스크롤 위치 — 다른 페이지/씬 상세를 다녀와도 위치 복원 (언마운트돼도 유지)
let savedGridScroll = 0

function SceneGrid(): React.JSX.Element {
  const scenes = useScenesStore((s) => s.scenes)
  const activePresetId = useScenesStore((s) => s.activePresetId)
  const create = useScenesStore((s) => s.create)
  const editMode = useScenesStore((s) => s.editMode)
  const setEditMode = useScenesStore((s) => s.setEditMode)
  const columns = useScenesStore((s) => s.columns)
  const setColumns = useScenesStore((s) => s.setColumns)
  const cardOrientation = useScenesStore((s) => s.cardOrientation)
  const setCardOrientation = useScenesStore((s) => s.setCardOrientation)
  const adjustReserveAll = useScenesStore((s) => s.adjustReserveAll)
  const clearReserveAll = useScenesStore((s) => s.clearReserveAll)
  const reorder = useScenesStore((s) => s.reorder)
  const additionsEnabled = useScenesStore((s) => s.additionsEnabled)
  const setAdditionsEnabled = useScenesStore((s) => s.setAdditionsEnabled)
  const t = useT()

  // 스크롤 위치 복원 — 마운트 직후 + 씬 목록이 늦게 로드된 경우 한 번 더
  const scrollRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedGridScroll
  }, [])
  useEffect(() => {
    const el = scrollRef.current
    if (el && savedGridScroll > 0 && el.scrollTop === 0) el.scrollTop = savedGridScroll
  }, [scenes.length])

  // Only the generating card subscribes to streaming preview frames.
  const generatingSceneId = useGenerationStore(
    (s) => s.queue?.items.find((i) => i.state === 'generating')?.request.sceneId ?? null
  )

  const [exporting, setExporting] = useState(false)
  async function exportJson(): Promise<void> {
    if (exporting) return
    setExporting(true)
    try {
      const { saved } = await window.nais.invoke('scenes:exportJson', { presetId: activePresetId })
      if (saved) toast(t('ui.exportComplete'), 'success')
    } catch {
      toast(t('ui.exportFailed'), 'error')
    } finally {
      setExporting(false)
    }
  }
  async function importJson(): Promise<void> {
    let result: { count: number; unrecognized?: boolean; canceled?: boolean }
    try {
      result = await window.nais.invoke('scenes:importJson', { presetId: activePresetId })
    } catch (e) {
      toast(t('ui.sceneImportFailedValue', e instanceof Error ? e.message : String(e)), 'error')
      return
    }
    if (result.canceled) return
    if (result.unrecognized) toast(t('ui.unrecognizedSceneJson'), 'error')
    else if (result.count > 0) {
      toast(t('ui.importedValueScenes', result.count), 'success')
      void useScenesStore.getState().load()
    } else toast(t('ui.noScenesToImport'), 'info')
  }
  async function exportZip(): Promise<void> {
    if (exporting) return
    if (scenes.every((s) => s.imageCount === 0)) {
      toast(t('ui.noImagesToExport'), 'info')
      return
    }
    setExporting(true)
    try {
      const { count } = await window.nais.invoke('scenes:exportZip', { presetId: activePresetId })
      if (count > 0) toast(t('ui.exportedValueImages', count), 'success')
    } catch {
      toast(t('ui.exportFailed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-surface">
      {/* 툴바 — 한 행: 프리셋 드롭다운 + 아이콘(툴팁) */}
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        <PresetDropdown />
        <CastSelector />
        <div className="mx-1 h-5 w-px bg-line" />
        <IconBtn icon={<FileDown size={16} />} tip={t('ui.exportJson')} onClick={exportJson} />
        <IconBtn icon={<FileUp size={16} />} tip={t('ui.importJson')} onClick={importJson} />
        <IconBtn
          icon={<FolderArchive size={16} />}
          tip={t('ui.exportZip')}
          onClick={() => void exportZip()}
        />
        <IconBtn
          icon={<Pencil size={16} />}
          tip={t('ui.editMode')}
          active={editMode}
          onClick={() => setEditMode(!editMode)}
        />
        <IconBtn
          icon={<UserPlus size={16} />}
          tip="씬별 캐릭터 추가"
          active={additionsEnabled}
          onClick={() => void setAdditionsEnabled(!additionsEnabled)}
        />

        <div className="flex-1" />

        <IconBtn
          icon={<CalendarPlus size={16} />}
          tip={t('ui.queue1ForAll')}
          onClick={() => void adjustReserveAll(1)}
        />
        <IconBtn
          icon={<CalendarX size={16} />}
          tip={t('ui.cancelAllQueued')}
          onClick={async () => {
            if (!scenes.some((s) => s.reserveCount > 0)) return
            if (
              await askConfirm(t('ui.cancelAllQueued'), {
                confirmLabel: t('ui.clear'),
                danger: true
              })
            )
              void clearReserveAll()
          }}
        />
        <div className="mx-1 h-5 w-px bg-line" />
        {/* 카드 비율: 세로/가로/정사각 (해상도와 무관하게 고정) */}
        <IconBtn
          icon={
            cardOrientation === 'portrait' ? (
              <RectangleVertical size={16} />
            ) : cardOrientation === 'landscape' ? (
              <RectangleHorizontal size={16} />
            ) : (
              <Square size={16} />
            )
          }
          tip={
            cardOrientation === 'portrait'
              ? t('ui.portraitCardsClickLandscape')
              : cardOrientation === 'landscape'
                ? t('ui.landscapeCardsClickSquare')
                : t('ui.squareCardsClickPortrait')
          }
          onClick={() =>
            setCardOrientation(
              cardOrientation === 'portrait'
                ? 'landscape'
                : cardOrientation === 'landscape'
                  ? 'square'
                  : 'portrait'
            )
          }
        />
        {/* 열 수 (2~5) */}
        <div
          role="group"
          aria-label={t('ui.cardColumns')}
          className="flex items-center gap-0.5 rounded-md bg-surface-2 p-0.5"
        >
          {[2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => setColumns(n)}
              aria-label={t('ui.columnCount', n)}
              aria-pressed={columns === n}
              className={cn(
                'grid h-6 w-6 place-items-center rounded text-[12px] font-medium transition-colors',
                columns === n ? 'bg-paper text-ink shadow-sm' : 'text-muted hover:text-ink'
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {editMode && (
          <motion.div
            key="bulkbar"
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <BulkBar />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 카드 그리드 (열 수만큼 폭에 꽉 차게). scrollbar-gutter로 스크롤바 등장 시 밀림 방지 */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          savedGridScroll = e.currentTarget.scrollTop
        }}
        className="min-h-0 flex-1 overflow-y-auto p-3 no-scrollbar"
      >
        <SortableSceneGrid
          scenes={scenes}
          columns={columns}
          orientation={cardOrientation}
          onReorder={(ids) => void reorder(ids)}
        >
          {scenes.map((scene) => (
            <SceneCard key={scene.id} scene={scene} generating={scene.id === generatingSceneId} />
          ))}
          <button
            onClick={() => void create(t('ui.newScene'))}
            className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line text-faint transition hover:text-accent-ink"
            style={{ aspectRatio: CARD_ASPECT[cardOrientation] }}
          >
            <Plus size={22} />
            <span className="text-[12px]">{t('ui.addScene')}</span>
          </button>
        </SortableSceneGrid>
        {scenes.length === 0 && (
          <p className="mt-6 text-center text-[13px] text-faint">
            {t('ui.addASceneToSaveItsPromptAndResolutionQueueItWithThenGenerateWithf7ce9b6')}
          </p>
        )}
      </div>
    </div>
  )
}

/** 편집 모드 일괄 작업 바 */
function BulkBar(): React.JSX.Element {
  const selection = useScenesStore((s) => s.selection)
  const presets = useScenesStore((s) => s.presets)
  const activePresetId = useScenesStore((s) => s.activePresetId)
  const selectAll = useScenesStore((s) => s.selectAll)
  const clearSelection = useScenesStore((s) => s.clearSelection)
  const bulkMove = useScenesStore((s) => s.bulkMove)
  const bulkDelete = useScenesStore((s) => s.bulkDelete)
  const bulkSetResolution = useScenesStore((s) => s.bulkSetResolution)
  const bulkAdjustReserve = useScenesStore((s) => s.bulkAdjustReserve)
  const activeGroup = useScenesStore((s) => s.groups.find((group) => group.id === s.activeGroupId))
  const casts = useScenesStore((s) => s.casts)
  const activeCastId = useScenesStore((s) => s.activeCastId)
  const batchCount = useGenerationStore((s) => s.batchCount)
  const customResolutions = useResolutionsStore((s) => s.custom)
  const bulkClearFavorites = useScenesStore((s) => s.bulkClearFavorites)
  const bulkClearImages = useScenesStore((s) => s.bulkClearImages)
  const bulkExportZip = useScenesStore((s) => s.bulkExportZip)
  const t = useT()
  const [moveOpen, setMoveOpen] = useState(false)

  const n = selection.size
  const disabled = n === 0
  const activeCast = casts.find((c) => c.id === activeCastId) ?? null

  function reserveTip(delta: number): string {
    const step = Math.abs(delta) * (batchCount || 1)
    const who = activeGroup
      ? activeGroup.name || t('ui.unnamed')
      : activeCast
        ? t('ui.namedCast', activeCast.name || t('ui.unnamed'))
        : t('ui.sidebarSettings')
    return t('ui.adjustQueueForSelectedScenes', n, who, delta > 0 ? '+' : '-', step)
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-surface-2 px-3 py-2 text-[13px]">
      <span className="font-medium text-ink">{t('ui.valueSelected', n)}</span>
      <Button size="sm" variant="ghost" onClick={selectAll}>
        {t('ui.selectAll')}
      </Button>
      <Button size="sm" variant="ghost" onClick={clearSelection} disabled={disabled}>
        {t('ui.clear')}
      </Button>
      <div className="mx-1 h-4 w-px bg-line" />

      {/* 선택 씬만 예약 증감 — 단위·대상 출연은 카드의 +/-와 동일 */}
      <div className="flex items-center gap-0.5 rounded-full border border-line bg-paper p-0.5">
        <span className="px-1.5 text-[12px] text-muted">{t('ui.queue')}</span>
        <button
          className="grid size-5 place-items-center rounded-full text-ink hover:bg-surface-2 disabled:opacity-30"
          disabled={disabled}
          title={reserveTip(-1)}
          aria-label={reserveTip(-1)}
          onClick={() => void bulkAdjustReserve(-1)}
        >
          <Minus size={13} />
        </button>
        <button
          className="grid size-5 place-items-center rounded-full text-ink hover:bg-surface-2 disabled:opacity-30"
          disabled={disabled}
          title={reserveTip(1)}
          aria-label={reserveTip(1)}
          onClick={() => void bulkAdjustReserve(1)}
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="mx-1 h-4 w-px bg-line" />

      {/* 프리셋 이동 */}
      <Popover open={moveOpen} onOpenChange={setMoveOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" disabled={disabled}>
            {t('ui.moveToPreset')}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-44 p-1">
          {presets
            .filter((p) => p.id !== activePresetId)
            .map((p) => (
              <MenuItem
                key={p.id}
                label={p.name}
                onClick={() => {
                  setMoveOpen(false)
                  void bulkMove(p.id)
                }}
              />
            ))}
          {presets.filter((p) => p.id !== activePresetId).length === 0 && (
            <p className="px-2 py-1.5 text-[12px] text-faint">{t('ui.noOtherPresets')}</p>
          )}
        </PopoverContent>
      </Popover>

      {/* 해상도 일괄 (기본 + 커스텀) — value="" 제어로 같은 해상도를 다른 선택에도 재적용 가능 */}
      <Select
        value=""
        onValueChange={(v) => {
          const [w, h] = v.split('x').map(Number)
          if (w && h) void bulkSetResolution(w, h)
        }}
      >
        <SelectTrigger className="h-8 w-40" disabled={disabled}>
          <SelectValue placeholder={t('ui.changeResolution')} />
        </SelectTrigger>
        <SelectContent>
          {RESOLUTIONS.map((r) => (
            <SelectItem key={r.label} value={`${r.width}x${r.height}`}>
              {t(r.label)}
            </SelectItem>
          ))}
          {customResolutions.map((r) => (
            <SelectItem key={r.label} value={`${r.width}x${r.height}`}>
              {r.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        aria-label={t('ui.exportZip')}
        title={t('ui.exportZip')}
        onClick={() => void bulkExportZip()}
      >
        <FolderArchive size={13} /> {t('ui.exportZip')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={async () => {
          if (
            await askConfirm(t('ui.removeFavorites'), {
              confirmLabel: t('ui.clear'),
              danger: true
            })
          )
            void bulkClearFavorites()
        }}
      >
        {t('ui.removeFavorites')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={async () => {
          if (
            await askConfirm(t('ui.clearImages'), {
              message: t(
                'ui.deletesAllGeneratedImagesOfTheValueSelectedScenesThisCannotBeUndone',
                n
              ),
              confirmLabel: t('ui.clear.719ea39'),
              danger: true
            })
          )
            void bulkClearImages()
        }}
      >
        {t('ui.clearImages')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-danger-ink"
        disabled={disabled}
        onClick={async () => {
          if (
            await askConfirm(t('ui.deleteScene'), {
              message: t('ui.deletesTheValueSelectedScenes', n),
              confirmLabel: t('ui.delete'),
              danger: true
            })
          )
            void bulkDelete()
        }}
      >
        <Trash2 size={13} /> {t('ui.delete')}
      </Button>
    </div>
  )
}

/**
 * 예약 배지 목록 — 사이드바('') 예약은 빨강(color: null → bg-danger), 출연 예약은 출연 고유색.
 * 삭제된 출연의 잔여 예약은 회색으로 표시해 정리할 수 있게 한다.
 */
function reserveBadgeLabel(
  b: { key: string; name: string; deleted?: boolean },
  t: ReturnType<typeof useT>
): string {
  if (b.key === '') return t('ui.sidebarSettings')
  if (b.deleted) return t('ui.deletedCast')
  return b.name || t('ui.unnamed')
}

function reserveBadges(
  scene: Scene,
  casts: SceneCast[]
): { key: string; name: string; count: number; color: string | null; deleted?: boolean }[] {
  const out: {
    key: string
    name: string
    count: number
    color: string | null
    deleted?: boolean
  }[] = []
  const sidebar = scene.reserves[''] ?? 0
  if (sidebar > 0) out.push({ key: '', name: '', count: sidebar, color: null })
  for (const c of casts) {
    const n = scene.reserves[c.id] ?? 0
    if (n > 0) out.push({ key: c.id, name: c.name, count: n, color: c.color })
  }
  for (const [id, n] of Object.entries(scene.reserves)) {
    if (id !== '' && n > 0 && !casts.some((c) => c.id === id))
      out.push({ key: id, name: '', count: n, color: null, deleted: true })
  }
  return out
}

const SceneCard = memo(function SceneCard({
  scene,
  generating
}: {
  scene: Scene
  generating: boolean
}): React.JSX.Element {
  const live = useGenerationStore((s) => (generating ? s.previewPng : null))
  const editMode = useScenesStore((s) => s.editMode)
  const cardOrientation = useScenesStore((s) => s.cardOrientation)
  const checked = useScenesStore((s) => s.selection.has(scene.id))
  const toggleSelected = useScenesStore((s) => s.toggleSelected)
  const rangeSelect = useScenesStore((s) => s.rangeSelect)
  const select = useScenesStore((s) => s.select)
  const update = useScenesStore((s) => s.update)
  const duplicate = useScenesStore((s) => s.duplicate)
  const remove = useScenesStore((s) => s.remove)
  const adjustReserve = useScenesStore((s) => s.adjustReserve)
  const setReserve = useScenesStore((s) => s.setReserve)
  const casts = useScenesStore((s) => s.casts)
  const activeCastId = useScenesStore((s) => s.activeCastId)
  const groups = useScenesStore((s) => s.groups)
  const activeGroupId = useScenesStore((s) => s.activeGroupId)
  const additionsEnabled = useScenesStore((s) => s.additionsEnabled)
  const cachedAddition = useScenesStore((s) => s.additions[scene.id])
  const hasAddition = cachedAddition === undefined ? scene.hasAddition : cachedAddition !== null
  const [additionOpen, setAdditionOpen] = useState(false)
  const t = useT()

  // +/- 는 현재 선택된 출연의 예약을 조작하므로 그 출연의 수만 표시 (배지가 전체 내역 담당)
  const activeCast = casts.find((c) => c.id === activeCastId) ?? null
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null
  const groupCastIds = activeGroup?.castIds.filter((id) => casts.some((c) => c.id === id)) ?? []
  const groupReserveCounts = groupCastIds.map((id) => scene.reserves[id] ?? 0)
  const groupEditValue = groupReserveCounts.every((count) => count === groupReserveCounts[0])
    ? (groupReserveCounts[0] ?? 0)
    : null
  const ctxCount = activeGroup
    ? groupCastIds.reduce((sum, id) => sum + (scene.reserves[id] ?? 0), 0)
    : (scene.reserves[activeCastId] ?? 0)

  // 이미지 우선순위: 생성 중 스트리밍 > 저장 썸네일(가벼움, 드래그 렉 방지) > 원본 > 없음.
  // 카드는 작게 표시되므로 640 webp 썸네일이면 충분히 선명하고, 풀해상도 대신 써서 드래그가 부드럽다.
  const src = live
    ? `data:image/png;base64,${live}`
    : scene.thumbnailUrl || (scene.thumbnailPath ? imageUrl(scene.thumbnailPath) : null)

  // 우클릭 메뉴/3-dot 공용 액션
  const renameScene = async (): Promise<void> => {
    const name = await askText(t('ui.sceneName'), scene.name)
    if (name) void update(scene.id, { name })
  }
  const openFolder = async (): Promise<void> => {
    const { ok } = await window.nais.invoke('scenes:openFolder', { sceneId: scene.id })
    if (!ok) toast(t('ui.noGeneratedImageFolderYet'), 'info')
  }
  const removeScene = async (): Promise<void> => {
    if (
      await askConfirm(t('ui.deleteScene'), {
        message: t('ui.deletesTheSceneValue', scene.name),
        confirmLabel: t('ui.delete'),
        danger: true
      })
    )
      void remove(scene.id)
  }

  return (
    <SceneCardFrame
      id={scene.id}
      name={scene.name}
      orientation={cardOrientation}
      editMode={editMode}
      selected={checked}
      actions={[
        {
          id: 'rename',
          icon: <Pencil size={13} />,
          label: t('ui.rename'),
          onSelect: () => void renameScene()
        },
        {
          id: 'duplicate',
          icon: <Copy size={13} />,
          label: t('ui.duplicate'),
          onSelect: () => void duplicate(scene.id)
        },
        {
          id: 'folder',
          icon: <FolderOpen size={13} />,
          label: t('ui.openFolder'),
          onSelect: () => void openFolder()
        },
        {
          id: 'delete',
          icon: <Trash2 size={13} />,
          label: t('ui.delete'),
          danger: true,
          onSelect: () => void removeScene()
        }
      ]}
      onClick={(event) =>
        editMode
          ? event.shiftKey
            ? rangeSelect(scene.id)
            : toggleSelected(scene.id)
          : select(scene.id)
      }
    >
      {/* 배경 이미지 (생성 중이면 스트리밍 프리뷰) */}
      {src ? (
        <img
          src={src}
          className="h-full w-full cursor-pointer object-cover"
          draggable={false}
          {...thumbnailFallback(scene.thumbnailPath)}
          alt=""
        />
      ) : (
        <div className="flex h-full w-full cursor-pointer items-center justify-center bg-paper text-faint">
          <ImageOff size={26} strokeWidth={1.3} />
        </div>
      )}

      {/* 생성 준비 중(프리뷰 뜨기 전) 스피너 */}
      {generating && !live && (
        <div className="absolute inset-0 grid place-items-center bg-black/40">
          <Loader2 size={28} className="animate-spin text-white" strokeWidth={2} />
        </div>
      )}

      {/* 예약 배지 — 좌측 상단 세로 스택: 사이드바 예약(빨강) + 출연별 고유색.
              출연이 많으면 카드 아래로 뚫고 나가므로 4개까지만 보이고 나머지는 +n 요약 */}
      {scene.reserveCount > 0 &&
        (() => {
          const badges = reserveBadges(scene, casts)
          const shown = badges.slice(0, 4)
          const rest = badges.slice(4)
          return (
            <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
              {shown.map((b) => (
                <span
                  key={b.key}
                  className={cn(
                    'grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-bold shadow',
                    b.deleted
                      ? 'bg-black/60 text-white/80'
                      : b.color === null
                        ? 'bg-danger text-on-danger'
                        : 'text-white'
                  )}
                  style={b.color ? { backgroundColor: b.color } : undefined}
                  title={t('ui.valueValueImages', reserveBadgeLabel(b, t), b.count)}
                >
                  {b.count}
                </span>
              ))}
              {rest.length > 0 && (
                <span
                  className="grid h-6 min-w-6 place-items-center rounded-full bg-black/60 px-1.5 text-[11px] font-bold text-white shadow"
                  title={rest
                    .map((b) => t('ui.valueValueImages', reserveBadgeLabel(b, t), b.count))
                    .join('\n')}
                >
                  +{rest.length}
                </span>
              )}
            </div>
          )
        })()}

      {/* 하단 그라디언트 + 이름 + 예약 +/- */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 pb-1.5 pt-6">
        <div className="pointer-events-auto flex items-end justify-between gap-1">
          <div className="min-w-0">
            {editMode ? (
              <input
                className="w-full truncate rounded bg-white/15 px-1 py-0.5 text-[13px] font-medium text-white outline-none placeholder:text-white/50 focus:bg-white/25"
                value={scene.name}
                aria-label={t('ui.sceneName')}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => void update(scene.id, { name: e.target.value })}
              />
            ) : (
              <div className="truncate text-[13px] font-semibold text-white drop-shadow">
                {scene.name}
              </div>
            )}
          </div>
          {/* 예약 +/- */}
          <div
            className="flex shrink-0 items-center gap-0.5 rounded-full bg-black/55 p-0.5"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {additionsEnabled && (
              <button
                className={cn(
                  'grid size-5 place-items-center rounded-full text-white hover:bg-white/20',
                  hasAddition && 'bg-accent'
                )}
                onClick={() => setAdditionOpen(true)}
                title="씬별 캐릭터 추가"
              >
                <UserPlus size={12} />
              </button>
            )}
            <button
              className="grid size-5 place-items-center rounded-full text-white hover:bg-white/20 disabled:opacity-30"
              disabled={ctxCount === 0}
              aria-label={t('ui.decreaseSceneQueue', scene.name)}
              onClick={() => void adjustReserve(scene.id, -1)}
            >
              <Minus size={13} />
            </button>
            <ReserveCount
              value={ctxCount}
              editValue={activeGroup ? groupEditValue : ctxCount}
              className={cn(
                'min-w-5 rounded-full px-1 text-center text-[12px] font-medium text-white',
                !activeCast && !activeGroup && ctxCount > 0 && 'bg-danger text-on-danger',
                activeGroup && ctxCount > 0 && 'bg-accent text-on-accent'
              )}
              style={activeCast && ctxCount > 0 ? { backgroundColor: activeCast.color } : undefined}
              title={
                activeGroup
                  ? t(
                      'ui.groupQueueSummary',
                      activeGroup.name,
                      ctxCount,
                      groupCastIds.length,
                      groupEditValue == null
                        ? t('ui.perCastCountsDiffer')
                        : t('ui.eachValueImages', groupEditValue)
                    )
                  : activeCast
                    ? t('ui.queuedForCastValue', activeCast.name)
                    : t('ui.queuedWithSidebarSettings')
              }
              onCommit={(n) => void setReserve(scene.id, n)}
            />
            <button
              className="grid size-5 place-items-center rounded-full text-white hover:bg-white/20"
              aria-label={t('ui.increaseSceneQueue', scene.name)}
              onClick={() => void adjustReserve(scene.id, 1)}
            >
              <Plus size={13} />
            </button>
          </div>
        </div>
      </div>
      <SceneAdditionDialog scene={scene} open={additionOpen} onOpenChange={setAdditionOpen} />
    </SceneCardFrame>
  )
})

function MenuItem({
  icon,
  label,
  onClick,
  danger
}: {
  icon?: React.ReactNode
  label: string
  onClick: () => void
  danger?: boolean
}): React.JSX.Element {
  return (
    <button
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-2',
        danger && 'text-danger-ink'
      )}
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  )
}
