import { describe, expect, it } from 'vitest'
import {
  assignThread,
  closePane,
  createWorkspace,
  findPane,
  listPanes,
  restoreWorkspace,
  resizeSplit,
  splitPane,
  toggleZoom,
} from './workspace'

describe('mux workspace', () => {
  it('recursively splits the focused pane without a pane-count limit', () => {
    const initial = createWorkspace('Build')
    const firstPaneId = initial.focusedPaneId

    const splitOnce = splitPane(initial, firstPaneId, 'horizontal')
    const secondPaneId = splitOnce.focusedPaneId
    const splitTwice = splitPane(splitOnce, secondPaneId, 'vertical')

    expect(splitOnce.root).toMatchObject({
      kind: 'split',
      direction: 'horizontal',
      children: [
        { kind: 'pane', id: firstPaneId },
        { kind: 'pane', id: secondPaneId },
      ],
    })
    expect(findPane(splitTwice.root, firstPaneId)).not.toBeNull()
    expect(findPane(splitTwice.root, secondPaneId)).not.toBeNull()
    expect(splitTwice.focusedPaneId).not.toBe(secondPaneId)
  })

  it('moves a task between panes and collapses the closed branch', () => {
    const initial = createWorkspace('Build')
    const firstPaneId = initial.focusedPaneId
    const split = splitPane(initial, firstPaneId, 'horizontal')
    const secondPaneId = split.focusedPaneId

    const assignedFirst = assignThread(split, firstPaneId, 'thread-123')
    const moved = assignThread(assignedFirst, secondPaneId, 'thread-123')
    const closed = closePane(moved, firstPaneId)

    expect(findPane(moved.root, firstPaneId)?.threadId).toBeNull()
    expect(findPane(moved.root, secondPaneId)?.threadId).toBe('thread-123')
    expect(listPanes(closed.root)).toEqual([
      expect.objectContaining({ id: secondPaneId, threadId: 'thread-123' }),
    ])
    expect(closed.focusedPaneId).toBe(secondPaneId)
  })

  it('resizes, zooms, and restores a persisted recursive layout', () => {
    const initial = createWorkspace('Research')
    const split = splitPane(initial, initial.focusedPaneId, 'vertical')
    if (split.root.kind !== 'split') throw new Error('expected split root')

    const resized = resizeSplit(split, split.root.id, 0.92)
    const zoomed = toggleZoom(resized, resized.focusedPaneId)
    const restored = restoreWorkspace(JSON.stringify(zoomed))

    expect(resized.root).toMatchObject({ kind: 'split', ratio: 0.85 })
    expect(zoomed.zoomedPaneId).toBe(zoomed.focusedPaneId)
    expect(restored).toEqual(zoomed)
    expect(restoreWorkspace('{"schemaVersion":2}')).toBeNull()
  })
})
