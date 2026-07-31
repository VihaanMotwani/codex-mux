import {
  assignThread,
  clearThread,
  createWorkspace,
  findPane,
  listPanes,
  restoreWorkspace,
  type MuxWorkspace,
} from './workspace'

export type MuxState = {
  schemaVersion: 1
  activeWorkspaceId: string
  workspaces: MuxWorkspace[]
}

export function createMuxState(): MuxState {
  const workspace = createWorkspace('Workspace 1')
  return {
    schemaVersion: 1,
    activeWorkspaceId: workspace.id,
    workspaces: [workspace],
  }
}

export function addWorkspace(state: MuxState, name: string): MuxState {
  const workspace = createWorkspace(name.trim() || `Workspace ${state.workspaces.length + 1}`)
  return {
    ...state,
    workspaces: [...state.workspaces, workspace],
  }
}

export function selectWorkspace(state: MuxState, workspaceId: string): MuxState {
  if (!state.workspaces.some((workspace) => workspace.id === workspaceId)) return state
  return {
    ...state,
    activeWorkspaceId: workspaceId,
  }
}

export function updateWorkspace(state: MuxState, nextWorkspace: MuxWorkspace): MuxState {
  if (!state.workspaces.some((workspace) => workspace.id === nextWorkspace.id)) return state
  return {
    ...state,
    workspaces: state.workspaces.map((workspace) => (
      workspace.id === nextWorkspace.id ? nextWorkspace : workspace
    )),
  }
}

export function renameWorkspace(state: MuxState, workspaceId: string, name: string): MuxState {
  const normalizedName = name.trim()
  if (!normalizedName) return state
  const workspace = state.workspaces.find((entry) => entry.id === workspaceId)
  if (!workspace || workspace.name === normalizedName) return state
  return updateWorkspace(state, { ...workspace, name: normalizedName })
}

export function removeWorkspace(state: MuxState, workspaceId: string): MuxState {
  if (state.workspaces.length === 1) return state
  const nextWorkspaces = state.workspaces.filter((workspace) => workspace.id !== workspaceId)
  if (nextWorkspaces.length === state.workspaces.length) return state
  return {
    ...state,
    workspaces: nextWorkspaces,
    activeWorkspaceId: state.activeWorkspaceId === workspaceId
      ? nextWorkspaces[0]!.id
      : state.activeWorkspaceId,
  }
}

export function assignThreadToPane(
  state: MuxState,
  workspaceId: string,
  paneId: string,
  threadId: string | null,
): MuxState {
  const targetWorkspace = state.workspaces.find((workspace) => workspace.id === workspaceId)
  if (!targetWorkspace) return state

  const targetPane = findPane(targetWorkspace.root, paneId)
  if (!targetPane) return state

  const alreadyExclusive = targetPane.threadId === threadId && (
    threadId === null
    || state.workspaces.every((workspace) => (
      listPanes(workspace.root).every((pane) => (
        pane.id === paneId || pane.threadId !== threadId
      ))
    ))
  )
  if (alreadyExclusive) return state

  return {
    ...state,
    workspaces: state.workspaces.map((workspace) => {
      const withoutPreviousOwner = threadId ? clearThread(workspace, threadId) : workspace
      if (workspace.id !== workspaceId) return withoutPreviousOwner
      return assignThread(withoutPreviousOwner, paneId, threadId)
    }),
  }
}

export function restoreMuxState(serialized: string): MuxState | null {
  try {
    const value: unknown = JSON.parse(serialized)
    if (
      typeof value !== 'object'
      || value === null
      || Array.isArray(value)
      || !('schemaVersion' in value)
      || value.schemaVersion !== 1
      || !('activeWorkspaceId' in value)
      || typeof value.activeWorkspaceId !== 'string'
      || !('workspaces' in value)
      || !Array.isArray(value.workspaces)
      || value.workspaces.length === 0
    ) {
      return null
    }
    const workspaces = value.workspaces.map((workspace) => (
      restoreWorkspace(JSON.stringify(workspace))
    ))
    if (workspaces.some((workspace) => workspace === null)) return null
    const restoredWorkspaces = workspaces as MuxWorkspace[]
    if (!restoredWorkspaces.some((workspace) => workspace.id === value.activeWorkspaceId)) return null
    return {
      schemaVersion: 1,
      activeWorkspaceId: value.activeWorkspaceId,
      workspaces: restoredWorkspaces,
    }
  } catch {
    return null
  }
}
