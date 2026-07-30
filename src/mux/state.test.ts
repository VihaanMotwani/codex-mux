import { describe, expect, it } from 'vitest'
import {
  addWorkspace,
  assignThreadToPane,
  createMuxState,
  removeWorkspace,
  renameWorkspace,
  restoreMuxState,
  selectWorkspace,
} from './state'
import { findPane } from './workspace'

describe('mux state', () => {
  it('keeps named workspaces while giving each task one pane owner', () => {
    const initial = createMuxState()
    const withResearch = addWorkspace(initial, 'Research')
    const build = withResearch.workspaces[0]!
    const research = withResearch.workspaces[1]!

    const assignedBuild = assignThreadToPane(
      withResearch,
      build.id,
      build.focusedPaneId,
      'thread-123',
    )
    const assignedResearch = assignThreadToPane(
      assignedBuild,
      research.id,
      research.focusedPaneId,
      'thread-123',
    )
    const selected = selectWorkspace(assignedResearch, research.id)

    expect(findPane(selected.workspaces[0]!.root, build.focusedPaneId)?.threadId).toBeNull()
    expect(findPane(selected.workspaces[1]!.root, research.focusedPaneId)?.threadId).toBe('thread-123')
    expect(selected.activeWorkspaceId).toBe(research.id)
  })

  it('renames, removes, and restores the full workspace collection', () => {
    const initial = addWorkspace(createMuxState(), 'Research')
    const renamed = renameWorkspace(initial, initial.workspaces[1]!.id, 'Ops')
    const selected = selectWorkspace(renamed, renamed.workspaces[1]!.id)
    const removed = removeWorkspace(selected, selected.activeWorkspaceId)
    const restored = restoreMuxState(JSON.stringify(removed))

    expect(removed.workspaces).toHaveLength(1)
    expect(removed.activeWorkspaceId).toBe(removed.workspaces[0]!.id)
    expect(restored).toEqual(removed)
    expect(removeWorkspace(removed, removed.activeWorkspaceId)).toBe(removed)
  })
})
