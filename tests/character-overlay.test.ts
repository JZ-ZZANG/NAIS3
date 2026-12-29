// @vitest-environment happy-dom
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CharacterOverlay } from '../src/renderer/src/components/character-overlay'
import { useCharactersStore } from '../src/renderer/src/stores/characters-store'
import { DEFAULT_REQUEST, useGenerationStore } from '../src/renderer/src/stores/generation-store'
import { useLanguageStore } from '../src/renderer/src/lib/i18n'
import { useLayoutStore } from '../src/renderer/src/stores/layout-store'
import type { NaisApi } from '../src/preload'
let root: Root
let container: HTMLDivElement
const invoke = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  invoke.mockResolvedValue({ counts: [] })
  window.nais = { invoke } as unknown as NaisApi
  useLanguageStore.setState({ lang: 'en' })
  useLayoutStore.setState({ multiPositionEditorEnabled: true })
  useGenerationStore.setState({ request: { ...DEFAULT_REQUEST, useCoords: true } })
  useCharactersStore.setState({
    items: [1, 2].map((id) => ({
      id,
      name: `Character ${id}`,
      prompt: 'girl',
      negativePrompt: '',
      enabled: true,
      center: { x: 0.5, y: 0.5 },
      folderId: null,
      thumbnail: ''
    })),
    folders: []
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  invoke.mockReset()
  vi.unstubAllGlobals()
})
it('immediately hides only the characters in the collapsed folder', async () => {
  const [inside, outside] = useCharactersStore.getState().items
  useCharactersStore.setState({
    folders: [{ id: 1, name: 'Cast', collapsed: false, color: null }],
    items: [{ ...inside, folderId: 1 }, outside]
  })
  await act(async () => root.render(h(CharacterOverlay)))
  const folder = [...container.querySelectorAll('button')].find((button) =>
    button.textContent.startsWith('Cast')
  )!
  expect(container.querySelectorAll('[data-char-card]')).toHaveLength(2)
  await act(async () => folder.click())
  const remaining = container.querySelectorAll('[data-char-card]')
  expect(remaining).toHaveLength(1)
  expect(remaining[0].textContent).toContain(outside.name)
})

it('preserves saved center coordinates when the sidebar mounts', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  expect(useCharactersStore.getState().items.map((c) => c.center)).toEqual([
    { x: 0.5, y: 0.5 },
    { x: 0.5, y: 0.5 }
  ])
  expect(invoke.mock.calls.filter(([channel]) => channel === 'chars:update')).toHaveLength(0)
})
it('allows both characters to be deliberately moved to the center', async () => {
  useCharactersStore.setState({
    items: useCharactersStore
      .getState()
      .items.map((c, i) => ({ ...c, center: { x: i ? 0.7 : 0.3, y: 0.5 } }))
  })
  await act(async () => root.render(h(CharacterOverlay)))
  await act(async () => useCharactersStore.getState().updateCard(1, { center: { x: 0.5, y: 0.5 } }))
  await act(async () => useCharactersStore.getState().updateCard(2, { center: { x: 0.5, y: 0.5 } }))
  expect(useCharactersStore.getState().items.map((c) => c.center.x)).toEqual([0.5, 0.5])
})
const positionCanvas = (): HTMLElement | null =>
  container.querySelector('[aria-label="Character position canvas"]')

it('hides only the shared canvas when the editor setting is off', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  await act(async () => useLayoutStore.getState().setMultiPositionEditorEnabled(false))
  expect(positionCanvas()).toBeNull()
  expect(container.textContent).toContain('0.500,0.500')
  expect(useGenerationStore.getState().request.useCoords).toBe(true)
  await act(async () => useLayoutStore.getState().setMultiPositionEditorEnabled(true))
  expect(positionCanvas()).not.toBeNull()
  expect(invoke.mock.calls.some(([channel]) => channel === 'chars:update')).toBe(false)
})

async function typeCoordinate(field: HTMLInputElement, text: string): Promise<void> {
  await act(async () => {
    field.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
    )
    field.click()
  })
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(0)
  expect(field.selectionEnd).toBe(field.value.length)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text)
    field.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })
}

it('opens the V5 picker on the first click and edits numbers on the next click', async () => {
  useLayoutStore.setState({ multiPositionEditorEnabled: false })
  useCharactersStore.setState({ items: useCharactersStore.getState().items.slice(0, 1) })
  await act(async () => root.render(h(CharacterOverlay)))
  const card = container.querySelector<HTMLElement>('[data-char-card]')!
  const firstNumber = card.querySelector<HTMLElement>('button[title] > span')!
  await act(async () => firstNumber.click())
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  expect(card.querySelector('input')).toBeNull()
  const edit = async (axis: 'X' | 'Y'): Promise<HTMLInputElement> => {
    const numbers = card.querySelectorAll<HTMLElement>('button[title] > span')
    await act(async () => numbers[axis === 'X' ? 0 : 1].click())
    const input = card.querySelector<HTMLInputElement>(`[aria-label="${axis} coordinate"]`)!
    expect(document.activeElement).toBe(input)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    return input
  }
  expect(card.querySelector('input')).toBeNull()
  const x = await edit('X')
  await typeCoordinate(x, '0.176')
  const y = card.querySelector<HTMLInputElement>('[aria-label="Y coordinate"]')!
  await typeCoordinate(y, '0.321')
  expect(document.querySelector('[role="dialog"] button[title="(0.176, 0.500)"]')).not.toBeNull()
  await act(async () =>
    y.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  )
  const center = { x: 0.176, y: 0.321 }
  expect(useCharactersStore.getState().items[0].center).toEqual(center)
  expect(invoke).toHaveBeenCalledWith('chars:update', { id: 1, patch: { center } })
  expect(card.textContent).toContain('0.176,0.321')
  expect(card.querySelector('input')).toBeNull()
  expect(document.querySelector('[role="dialog"] button[title="(0.176, 0.321)"]')).not.toBeNull()
  const invalid = await edit('X')
  await typeCoordinate(invalid, '2')
  await act(async () => invalid.blur())
  expect(card.textContent).toContain('0.176,0.321')
  const cancel = await edit('Y')
  await typeCoordinate(cancel, '0.9')
  await act(async () =>
    cancel.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
    )
  )
  expect(useCharactersStore.getState().items[0].center).toEqual(center)
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  const crosshair = card.querySelector<HTMLButtonElement>(
    '[aria-label="V5 freeform character positioning"]'
  )!
  await act(async () => card.querySelector<HTMLElement>('button[title] > span')!.click())
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  expect(card.querySelector('input')).toBeNull()
  await act(async () => crosshair.click())
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await act(async () => crosshair.click())
  const picker = document.querySelector('[role="dialog"]')!
  expect(picker.querySelector('button[title="(0.176, 0.321)"]')).not.toBeNull()
  expect(picker.querySelector('input')).toBeNull()
})

it('picks a point immediately after opening the V5 picker from the coordinates', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  const card = container.querySelector<HTMLElement>('[data-char-card]')!
  const numbers = [...card.querySelectorAll('button')].find(
    (node) => node.textContent === '0.500,0.500'
  )!
  const anchor = numbers.parentElement!
  expect(anchor.querySelector('svg')).not.toBeNull()
  const measureControl = vi
    .spyOn(anchor, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(100, 100, 104, 28))
  await act(async () => numbers.click())
  expect(measureControl).toHaveBeenCalled()
  const pad = document.querySelector<HTMLButtonElement>(
    '[role="dialog"] button[title="(0.500, 0.500)"]'
  )!
  vi.spyOn(pad, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 128, 128))
  Object.defineProperty(pad, 'setPointerCapture', { value: vi.fn() })
  for (const type of ['pointerdown', 'pointerup']) {
    await act(async () =>
      pad.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 42, clientY: 116 })
      )
    )
  }
  expect(card.textContent).toContain('0.250,0.750')
  expect(useCharactersStore.getState().items[0].center).toEqual({ x: 0.25, y: 0.75 })
})

it('edits percentages with one click in the shared V5 editor and keeps Escape local', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  const expand = container.querySelector<HTMLButtonElement>(
    '[aria-label="Expand position editor"]'
  )!
  await act(async () => expand.click())
  const dialog = document.querySelector('[role="dialog"]')!
  const x = dialog.querySelector<HTMLInputElement>('[aria-label="Character 2 X coordinate (%)"]')!
  const y = dialog.querySelector<HTMLInputElement>('[aria-label="Character 2 Y coordinate (%)"]')!
  expect(x.value).toBe('50.0')
  await typeCoordinate(x, '17.6')
  await typeCoordinate(y, '32.1')
  await act(async () =>
    y.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  )
  expect(useCharactersStore.getState().items[1].center).toEqual({ x: 0.176, y: 0.321 })
  expect(invoke).toHaveBeenCalledWith('chars:update', {
    id: 2,
    patch: { center: { x: 0.176, y: 0.321 } }
  })
  expect(container.textContent).toContain('0.176,0.321')
  expect(
    dialog.querySelector('[aria-label="Character 2 position: X 17.6%, Y 32.1%"]')
  ).not.toBeNull()
  await typeCoordinate(x, '99')
  await act(async () => useLanguageStore.setState({ lang: 'ko' }))
  expect(x.value).toBe('99')
  await act(async () =>
    x.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
    )
  )
  expect(document.querySelector('[role="dialog"]')).toBe(dialog)
  expect(x.value).toBe('17.6')
  await typeCoordinate(y, '101')
  await act(async () => y.blur())
  expect(y.value).toBe('32.1')
  expect(useCharactersStore.getState().items[0].center).toEqual({ x: 0.5, y: 0.5 })
})

it('keeps the legacy card picker as just the 5 by 5 grid', async () => {
  useGenerationStore.setState({
    request: { ...DEFAULT_REQUEST, model: 'nai-diffusion-4-5-full', useCoords: true }
  })
  await act(async () => root.render(h(CharacterOverlay)))
  const button = [...container.querySelectorAll('button')].find(
    (node) => node.textContent === '0.5,0.5'
  )!
  await act(async () => button.click())
  const picker = document.querySelector('[role="dialog"]')!
  expect(picker.querySelectorAll('button')).toHaveLength(25)
  expect(picker.querySelector('input')).toBeNull()
})

it('shares V5 coordinates between the canvas and individual cards', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  const marker = positionCanvas()!.querySelector('button')!
  await act(async () =>
    marker.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }))
  )
  expect(container.textContent).toContain('0.501,0.500')
  await act(async () => useCharactersStore.getState().updateCard(1, { center: { x: 0.2, y: 0.3 } }))
  expect(marker.getAttribute('aria-label')).toBe('Character 1 position: X 20.0%, Y 30.0%')
  await act(async () => useCharactersStore.getState().updateCard(2, { prompt: '  ' }))
  expect(positionCanvas()).toBeNull()
  expect(container.textContent).toContain('0.200,0.300')
})

it('keeps compact position controls and refreshes their precision when switching models', async () => {
  await act(async () => root.render(h(CharacterOverlay)))
  const coordinateButtons = (text: string): HTMLButtonElement[] =>
    Array.from(container.querySelectorAll('button')).filter((button) => button.textContent === text)
  expect(coordinateButtons('0.500,0.500')).toHaveLength(2)
  expect(positionCanvas()).not.toBeNull()
  await act(async () =>
    useGenerationStore.setState({
      request: { ...DEFAULT_REQUEST, model: 'nai-diffusion-4-5-full', useCoords: true }
    })
  )
  expect(coordinateButtons('0.500,0.500')).toHaveLength(0)
  expect(positionCanvas()).toBeNull()
  expect(coordinateButtons('0.5,0.5')).toHaveLength(2)
  await act(async () =>
    useGenerationStore.setState({ request: { ...DEFAULT_REQUEST, useCoords: true } })
  )
  expect(coordinateButtons('0.500,0.500')).toHaveLength(2)
})

it('allows position controls for a single active character', async () => {
  useCharactersStore.setState({ items: useCharactersStore.getState().items.slice(0, 1) })
  await act(async () => root.render(h(CharacterOverlay)))
  const positioning = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Set positions"]'
  )!
  expect(positioning.getAttribute('aria-disabled')).not.toBe('true')
  expect(positioning.getAttribute('data-state')).toBe('checked')
  expect(positionCanvas()).toBeNull()
  expect(
    Array.from(container.querySelectorAll('button')).some(
      (button) => button.textContent === '0.500,0.500'
    )
  ).toBe(true)
})
