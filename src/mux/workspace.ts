export type SplitDirection = 'horizontal' | 'vertical'

export type PaneNode = {
  kind: 'pane'
  id: string
  threadId: string | null
}

export type SplitNode = {
  kind: 'split'
  id: string
  direction: SplitDirection
  ratio: number
  children: [WorkspaceNode, WorkspaceNode]
}

export type WorkspaceNode = PaneNode | SplitNode

export type MuxWorkspace = {
  schemaVersion: 1
  id: string
  name: string
  root: WorkspaceNode
  focusedPaneId: string
  zoomedPaneId: string | null
}

function createId(prefix: 'workspace' | 'pane' | 'split'): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`
}

function createPane(threadId: string | null = null): PaneNode {
  return {
    kind: 'pane',
    id: createId('pane'),
    threadId,
  }
}

export function createWorkspace(name = 'Workspace 1'): MuxWorkspace {
  const pane = createPane()
  return {
    schemaVersion: 1,
    id: createId('workspace'),
    name,
    root: pane,
    focusedPaneId: pane.id,
    zoomedPaneId: null,
  }
}

export function findPane(node: WorkspaceNode, paneId: string): PaneNode | null {
  if (node.kind === 'pane') return node.id === paneId ? node : null
  return findPane(node.children[0], paneId) ?? findPane(node.children[1], paneId)
}

export function listPanes(node: WorkspaceNode): PaneNode[] {
  if (node.kind === 'pane') return [node]
  return [...listPanes(node.children[0]), ...listPanes(node.children[1])]
}

function mapPanes(node: WorkspaceNode, map: (pane: PaneNode) => PaneNode): WorkspaceNode {
  if (node.kind === 'pane') return map(node)
  return {
    ...node,
    children: [
      mapPanes(node.children[0], map),
      mapPanes(node.children[1], map),
    ],
  }
}

function replacePane(
  node: WorkspaceNode,
  paneId: string,
  replace: (pane: PaneNode) => WorkspaceNode,
): WorkspaceNode {
  if (node.kind === 'pane') return node.id === paneId ? replace(node) : node
  const first = replacePane(node.children[0], paneId, replace)
  const second = replacePane(node.children[1], paneId, replace)
  if (first === node.children[0] && second === node.children[1]) return node
  return {
    ...node,
    children: [first, second],
  }
}

export function splitPane(
  workspace: MuxWorkspace,
  paneId: string,
  direction: SplitDirection,
): MuxWorkspace {
  if (!findPane(workspace.root, paneId)) return workspace

  const nextPane = createPane()
  const nextRoot = replacePane(workspace.root, paneId, (pane) => ({
    kind: 'split',
    id: createId('split'),
    direction,
    ratio: 0.5,
    children: [pane, nextPane],
  }))

  return {
    ...workspace,
    root: nextRoot,
    focusedPaneId: nextPane.id,
    zoomedPaneId: null,
  }
}

export function assignThread(
  workspace: MuxWorkspace,
  paneId: string,
  threadId: string | null,
): MuxWorkspace {
  if (!findPane(workspace.root, paneId)) return workspace

  const nextRoot = mapPanes(workspace.root, (pane) => {
    if (pane.id === paneId) return { ...pane, threadId }
    if (threadId && pane.threadId === threadId) return { ...pane, threadId: null }
    return pane
  })

  return {
    ...workspace,
    root: nextRoot,
    focusedPaneId: paneId,
  }
}

export function clearThread(workspace: MuxWorkspace, threadId: string): MuxWorkspace {
  let changed = false
  const nextRoot = mapPanes(workspace.root, (pane) => {
    if (pane.threadId !== threadId) return pane
    changed = true
    return { ...pane, threadId: null }
  })
  return changed ? { ...workspace, root: nextRoot } : workspace
}

function removePane(node: WorkspaceNode, paneId: string): WorkspaceNode | null {
  if (node.kind === 'pane') return node.id === paneId ? null : node

  const first = removePane(node.children[0], paneId)
  if (first === null) return node.children[1]

  const second = removePane(node.children[1], paneId)
  if (second === null) return first

  if (first === node.children[0] && second === node.children[1]) return node
  return {
    ...node,
    children: [first, second],
  }
}

export function closePane(workspace: MuxWorkspace, paneId: string): MuxWorkspace {
  if (workspace.root.kind === 'pane' || !findPane(workspace.root, paneId)) return workspace
  const nextRoot = removePane(workspace.root, paneId)
  if (!nextRoot) return workspace

  const currentFocus = findPane(nextRoot, workspace.focusedPaneId)
  const focusedPaneId = currentFocus?.id ?? listPanes(nextRoot)[0]!.id

  return {
    ...workspace,
    root: nextRoot,
    focusedPaneId,
    zoomedPaneId: workspace.zoomedPaneId === paneId ? null : workspace.zoomedPaneId,
  }
}

function resizeNode(node: WorkspaceNode, splitId: string, ratio: number): WorkspaceNode {
  if (node.kind === 'pane') return node
  if (node.id === splitId) return { ...node, ratio }
  const first = resizeNode(node.children[0], splitId, ratio)
  const second = resizeNode(node.children[1], splitId, ratio)
  if (first === node.children[0] && second === node.children[1]) return node
  return {
    ...node,
    children: [first, second],
  }
}

export function resizeSplit(
  workspace: MuxWorkspace,
  splitId: string,
  ratio: number,
): MuxWorkspace {
  if (!Number.isFinite(ratio)) return workspace
  const clampedRatio = Math.min(0.85, Math.max(0.15, ratio))
  const nextRoot = resizeNode(workspace.root, splitId, clampedRatio)
  return nextRoot === workspace.root ? workspace : { ...workspace, root: nextRoot }
}

export function toggleZoom(workspace: MuxWorkspace, paneId: string): MuxWorkspace {
  if (!findPane(workspace.root, paneId)) return workspace
  return {
    ...workspace,
    focusedPaneId: paneId,
    zoomedPaneId: workspace.zoomedPaneId === paneId ? null : paneId,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function restoreNode(value: unknown): WorkspaceNode | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  if (value.kind === 'pane') {
    if (value.threadId !== null && typeof value.threadId !== 'string') return null
    return {
      kind: 'pane',
      id: value.id,
      threadId: value.threadId,
    }
  }
  if (
    value.kind !== 'split'
    || (value.direction !== 'horizontal' && value.direction !== 'vertical')
    || typeof value.ratio !== 'number'
    || !Array.isArray(value.children)
    || value.children.length !== 2
  ) {
    return null
  }
  const first = restoreNode(value.children[0])
  const second = restoreNode(value.children[1])
  if (!first || !second) return null
  return {
    kind: 'split',
    id: value.id,
    direction: value.direction,
    ratio: Math.min(0.85, Math.max(0.15, value.ratio)),
    children: [first, second],
  }
}

export function restoreWorkspace(serialized: string): MuxWorkspace | null {
  try {
    const value: unknown = JSON.parse(serialized)
    if (
      !isRecord(value)
      || value.schemaVersion !== 1
      || typeof value.id !== 'string'
      || typeof value.name !== 'string'
      || typeof value.focusedPaneId !== 'string'
      || (value.zoomedPaneId !== null && typeof value.zoomedPaneId !== 'string')
    ) {
      return null
    }
    const root = restoreNode(value.root)
    if (!root || !findPane(root, value.focusedPaneId)) return null
    if (value.zoomedPaneId && !findPane(root, value.zoomedPaneId)) return null
    return {
      schemaVersion: 1,
      id: value.id,
      name: value.name,
      root,
      focusedPaneId: value.focusedPaneId,
      zoomedPaneId: value.zoomedPaneId,
    }
  } catch {
    return null
  }
}
