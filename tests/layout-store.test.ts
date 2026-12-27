// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NaisApi } from '../src/preload/index'
import { useLayoutStore } from '../src/renderer/src/stores/layout-store'

const invoke = vi.fn()

beforeEach(() => {
  invoke.mockReset()
  invoke.mockImplementation(async (channel: string, request?: { key?: string }) => {
    if (channel !== 'settings:get') return undefined
    return {
      value: request?.key === 'ui_quick_generation_controls' ? '1' : null
    }
  })
  window.nais = { invoke, on: () => () => {} } as NaisApi
})

describe('layout settings', () => {
  it('shows the multi-character editor by default and remembers when it is disabled', async () => {
    await useLayoutStore.getState().hydrate()
    expect(useLayoutStore.getState().multiPositionEditorEnabled).toBe(true)
    useLayoutStore.getState().setMultiPositionEditorEnabled(false)
    expect(invoke).toHaveBeenCalledWith('settings:set', {
      key: 'ui_multi_position_editor',
      value: '0'
    })
    useLayoutStore.setState({ multiPositionEditorEnabled: true })
    invoke.mockImplementation(async (_, { key }) => ({
      value: key === 'ui_multi_position_editor' ? '0' : null
    }))
    await useLayoutStore.getState().hydrate()
    expect(useLayoutStore.getState().multiPositionEditorEnabled).toBe(false)
  })

  it('hydrates the opt-in quick generation controls setting', async () => {
    await useLayoutStore.getState().hydrate()

    expect(useLayoutStore.getState().quickGenerationControlsEnabled).toBe(true)
  })

  it('persists quick generation controls changes', () => {
    useLayoutStore.getState().setQuickGenerationControlsEnabled(false)

    expect(useLayoutStore.getState().quickGenerationControlsEnabled).toBe(false)
    expect(invoke).toHaveBeenCalledWith('settings:set', {
      key: 'ui_quick_generation_controls',
      value: '0'
    })
  })
})
