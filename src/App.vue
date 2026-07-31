<template>
  <div class="mux-app" :class="{ 'is-native': isNative }">
    <aside class="mux-sidebar">
      <header class="mux-brand">
        <div class="mux-mark" aria-hidden="true">
          <span />
          <span />
        </div>
        <div>
          <h1>CODEX MUX</h1>
          <p>LOCAL TASK CONTROL</p>
        </div>
        <span class="mux-local-badge">LOCAL</span>
      </header>

      <div class="mux-search">
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="7.5" cy="7.5" r="4.5" />
          <path d="m11 11 4 4" />
        </svg>
        <input v-model="searchQuery" type="search" placeholder="Find a task" aria-label="Find a task" />
        <kbd>⌘K</kbd>
      </div>

      <div class="mux-task-heading">
        <span>OPEN TASKS</span>
        <button type="button" title="Refresh tasks" aria-label="Refresh tasks" @click="void loadThreads()">
          ↻
        </button>
      </div>

      <div class="mux-task-list">
        <p v-if="isLoadingThreads && filteredGroups.length === 0" class="mux-empty-list">Reading local tasks…</p>
        <p v-else-if="threadError" class="mux-list-error">{{ threadError }}</p>
        <p v-else-if="filteredGroups.length === 0" class="mux-empty-list">No matching tasks.</p>

        <section v-for="group in filteredGroups" :key="group.projectName" class="mux-task-group">
          <h2>{{ group.projectName }}</h2>
          <button
            v-for="thread in group.threads"
            :key="thread.id"
            class="mux-task-row"
            :class="{
              'is-open': openThreadIds.has(thread.id),
              'is-running': thread.inProgress,
              'needs-input': thread.pendingRequestState,
            }"
            type="button"
            draggable="true"
            @click="assignTask(thread.id)"
            @dragstart="onTaskDragStart($event, thread.id)"
          >
            <span class="mux-task-state" aria-hidden="true" />
            <span class="mux-task-copy">
              <strong>{{ thread.title }}</strong>
              <small>{{ threadStatus(thread) }}</small>
            </span>
            <span v-if="openThreadIds.has(thread.id)" class="mux-open-indicator">●</span>
          </button>
        </section>
      </div>

      <footer class="mux-sidebar-footer">
        <span><i class="is-online" /> app-server connected</span>
        <span>{{ allThreads.length }} tasks</span>
      </footer>
    </aside>

    <main class="mux-main">
      <header class="mux-titlebar">
        <nav class="mux-workspace-tabs" aria-label="Workspaces">
          <div
            v-for="workspace in muxState.workspaces"
            :key="workspace.id"
            class="mux-workspace-tab"
            :class="{ 'is-active': workspace.id === muxState.activeWorkspaceId }"
          >
            <input
              v-if="renamingWorkspaceId === workspace.id"
              ref="renameInput"
              v-model="workspaceNameDraft"
              type="text"
              aria-label="Workspace name"
              @keydown.enter.prevent="commitWorkspaceRename"
              @keydown.esc.prevent="cancelWorkspaceRename"
              @blur="commitWorkspaceRename"
            />
            <button
              v-else
              type="button"
              @click="selectWorkspaceById(workspace.id)"
              @dblclick="beginWorkspaceRename(workspace.id, workspace.name)"
            >
              {{ workspace.name }}
              <span>{{ listPanes(workspace.root).length }}</span>
            </button>
            <button
              v-if="workspace.id === muxState.activeWorkspaceId && muxState.workspaces.length > 1"
              class="mux-tab-close"
              type="button"
              title="Remove workspace"
              aria-label="Remove workspace"
              @click="removeWorkspaceById(workspace.id)"
            >
              ×
            </button>
          </div>
          <button class="mux-add-workspace" type="button" title="New workspace" aria-label="New workspace" @click="createNamedWorkspace">
            +
          </button>
        </nav>

        <div class="mux-global-actions">
          <span class="mux-shortcut-hint">⌘D split right · ⇧⌘D split down</span>
          <button type="button" @click="showNewTask">NEW TASK</button>
        </div>
      </header>

      <section class="mux-canvas">
        <MuxWorkspaceNode
          v-if="activeWorkspace && isStateReady"
          :node="visibleRoot"
          :thread-by-id="threadById"
          :focused-pane-id="activeWorkspace.focusedPaneId"
          :zoomed-pane-id="activeWorkspace.zoomedPaneId"
          :pane-count="activePaneCount"
          @focus="focusPane"
          @split="splitFocusedPane"
          @zoom="zoomPane"
          @close="closeWorkspacePane"
          @assign="assignTask"
          @resize="resizeWorkspaceSplit"
        />
        <div v-else class="mux-state-loading">Restoring workspace…</div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { getThreadGroups } from './api/codexGateway'
import MuxWorkspaceNode from './components/mux/MuxWorkspaceNode.vue'
import {
  addWorkspace,
  assignThreadToPane,
  createMuxState,
  removeWorkspace,
  renameWorkspace,
  restoreMuxState,
  selectWorkspace,
  updateWorkspace,
  type MuxState,
} from './mux/state'
import {
  closePane,
  findPane,
  listPanes,
  resizeSplit,
  splitPane,
  toggleZoom,
  type SplitDirection,
} from './mux/workspace'
import type { UiProjectGroup, UiThread } from './types/codex'

const MUX_STATE_KEY = 'codex-mux.state.v1'
const THREAD_REFRESH_MS = 5000
const isNative = new URLSearchParams(window.location.search).get('native') === '1'
const nativeStateBridge = isNative ? window.codexMuxNative : undefined

const muxState = ref<MuxState>(loadInitialMuxState())
const isStateReady = ref(!nativeStateBridge)
const groups = ref<UiProjectGroup[]>([])
const searchQuery = ref('')
const isLoadingThreads = ref(false)
const threadError = ref('')
const renamingWorkspaceId = ref('')
const workspaceNameDraft = ref('')
const renameInput = ref<HTMLInputElement[] | null>(null)
let refreshTimer: number | null = null

const activeWorkspace = computed(() => (
  muxState.value.workspaces.find((workspace) => workspace.id === muxState.value.activeWorkspaceId)
  ?? muxState.value.workspaces[0]
))

const activePaneCount = computed(() => (
  activeWorkspace.value ? listPanes(activeWorkspace.value.root).length : 0
))

const visibleRoot = computed(() => {
  const workspace = activeWorkspace.value
  if (!workspace) throw new Error('Codex Mux requires one workspace')
  if (!workspace.zoomedPaneId) return workspace.root
  return findPane(workspace.root, workspace.zoomedPaneId) ?? workspace.root
})

const allThreads = computed(() => groups.value.flatMap((group) => group.threads))

const threadById = computed<Record<string, UiThread>>(() => Object.fromEntries(
  allThreads.value.map((thread) => [thread.id, thread]),
))

const openThreadIds = computed(() => new Set(
  muxState.value.workspaces.flatMap((workspace) => (
    listPanes(workspace.root)
      .map((pane) => pane.threadId)
      .filter((threadId): threadId is string => Boolean(threadId))
  )),
))

const filteredGroups = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return groups.value
  return groups.value
    .map((group) => ({
      ...group,
      threads: group.threads.filter((thread) => (
        thread.title.toLowerCase().includes(query)
        || thread.preview.toLowerCase().includes(query)
        || thread.cwd.toLowerCase().includes(query)
      )),
    }))
    .filter((group) => group.threads.length > 0)
})

watch(
  muxState,
  (value) => {
    const serialized = JSON.stringify(value)
    if (nativeStateBridge) {
      if (isStateReady.value) {
        void nativeStateBridge.saveState(serialized).catch((error: unknown) => {
          console.error('Could not persist the Codex Mux workspace:', error)
        })
      }
      return
    }
    window.localStorage.setItem(MUX_STATE_KEY, serialized)
  },
  { deep: false },
)

function loadInitialMuxState(): MuxState {
  if (typeof window === 'undefined') return createMuxState()
  if (nativeStateBridge) return createMuxState()
  const saved = window.localStorage.getItem(MUX_STATE_KEY)
  return saved ? restoreMuxState(saved) ?? createMuxState() : createMuxState()
}

async function restoreNativeMuxState(): Promise<void> {
  if (!nativeStateBridge) return
  try {
    const serialized = await nativeStateBridge.loadState()
    const restored = serialized ? restoreMuxState(serialized) : null
    if (restored) muxState.value = restored
  } catch (error) {
    console.error('Could not restore the Codex Mux workspace:', error)
  } finally {
    isStateReady.value = true
  }
}

async function loadThreads(): Promise<void> {
  if (isLoadingThreads.value) return
  isLoadingThreads.value = true
  try {
    groups.value = await getThreadGroups()
    threadError.value = ''
  } catch (error) {
    threadError.value = error instanceof Error ? error.message : 'Could not read local Codex tasks'
  } finally {
    isLoadingThreads.value = false
  }
}

function threadStatus(thread: UiThread): string {
  if (thread.pendingRequestState === 'approval') return 'approval needed'
  if (thread.pendingRequestState === 'response') return 'answer needed'
  if (thread.inProgress) return 'working'
  return thread.preview || 'idle'
}

function mutateActiveWorkspace(
  mutate: (workspace: NonNullable<typeof activeWorkspace.value>) => NonNullable<typeof activeWorkspace.value>,
): void {
  const workspace = activeWorkspace.value
  if (!workspace) return
  muxState.value = updateWorkspace(muxState.value, mutate(workspace))
}

function focusPane(paneId: string): void {
  mutateActiveWorkspace((workspace) => (
    workspace.focusedPaneId === paneId ? workspace : { ...workspace, focusedPaneId: paneId }
  ))
}

function splitFocusedPane(paneId: string, direction: SplitDirection): void {
  mutateActiveWorkspace((workspace) => splitPane(workspace, paneId, direction))
}

function closeWorkspacePane(paneId: string): void {
  mutateActiveWorkspace((workspace) => closePane(workspace, paneId))
}

function zoomPane(paneId: string): void {
  mutateActiveWorkspace((workspace) => toggleZoom(workspace, paneId))
}

function resizeWorkspaceSplit(splitId: string, ratio: number): void {
  mutateActiveWorkspace((workspace) => resizeSplit(workspace, splitId, ratio))
}

function assignTask(threadId: string, paneId?: string): void {
  const workspace = activeWorkspace.value
  if (!workspace) return
  const targetPaneId = paneId || workspace.focusedPaneId
  muxState.value = assignThreadToPane(
    muxState.value,
    workspace.id,
    targetPaneId,
    threadId,
  )
}

function showNewTask(): void {
  const workspace = activeWorkspace.value
  if (!workspace) return
  muxState.value = assignThreadToPane(
    muxState.value,
    workspace.id,
    workspace.focusedPaneId,
    null,
  )
}

function onTaskDragStart(event: DragEvent, threadId: string): void {
  event.dataTransfer?.setData('application/x-codex-thread', threadId)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function selectWorkspaceById(workspaceId: string): void {
  muxState.value = selectWorkspace(muxState.value, workspaceId)
}

function createNamedWorkspace(): void {
  const next = addWorkspace(muxState.value, `Workspace ${muxState.value.workspaces.length + 1}`)
  const created = next.workspaces[next.workspaces.length - 1]!
  muxState.value = selectWorkspace(next, created.id)
  beginWorkspaceRename(created.id, created.name)
}

function removeWorkspaceById(workspaceId: string): void {
  muxState.value = removeWorkspace(muxState.value, workspaceId)
}

function beginWorkspaceRename(workspaceId: string, name: string): void {
  renamingWorkspaceId.value = workspaceId
  workspaceNameDraft.value = name
  void nextTick(() => renameInput.value?.[0]?.select())
}

function commitWorkspaceRename(): void {
  if (!renamingWorkspaceId.value) return
  muxState.value = renameWorkspace(
    muxState.value,
    renamingWorkspaceId.value,
    workspaceNameDraft.value,
  )
  renamingWorkspaceId.value = ''
}

function cancelWorkspaceRename(): void {
  renamingWorkspaceId.value = ''
}

function onWindowKeyDown(event: KeyboardEvent): void {
  if (event.metaKey && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    document.querySelector<HTMLInputElement>('.mux-search input')?.focus()
    return
  }
  if (!event.metaKey || event.key.toLowerCase() !== 'd') return
  event.preventDefault()
  const workspace = activeWorkspace.value
  if (!workspace) return
  splitFocusedPane(workspace.focusedPaneId, event.shiftKey ? 'vertical' : 'horizontal')
}

function onPaneMessage(event: MessageEvent): void {
  if (event.origin !== window.location.origin || typeof event.data !== 'object' || event.data === null) return
  const data = event.data as Record<string, unknown>
  if (data.type === 'codex-mux:pane-focus' && typeof data.paneId === 'string') {
    focusPane(data.paneId)
    return
  }
  if (
    data.type === 'codex-mux:thread-selected'
    && typeof data.paneId === 'string'
    && typeof data.threadId === 'string'
    && data.threadId
  ) {
    assignTask(data.threadId, data.paneId)
    void loadThreads()
  }
}

onMounted(() => {
  document.title = 'Codex Mux'
  window.addEventListener('keydown', onWindowKeyDown)
  window.addEventListener('message', onPaneMessage)
  void restoreNativeMuxState()
  void loadThreads()
  refreshTimer = window.setInterval(() => void loadThreads(), THREAD_REFRESH_MS)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeyDown)
  window.removeEventListener('message', onPaneMessage)
  if (refreshTimer !== null) window.clearInterval(refreshTimer)
})
</script>

<style scoped>
.mux-app {
  --mux-bg: #0b0c0a;
  --mux-panel: #151612;
  --mux-line: #2a2c25;
  --mux-text: #f0f0e8;
  --mux-muted: #7f8277;
  --mux-accent: #d7ff64;
  display: grid;
  grid-template-columns: 284px minmax(0, 1fr);
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  color: var(--mux-text);
  background: var(--mux-bg);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
}

.mux-sidebar {
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr) auto;
  min-height: 0;
  background: #11120f;
  border-right: 1px solid var(--mux-line);
}

.mux-state-loading {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  color: #6f7368;
  font: 600 10px/1 "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.mux-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  height: 68px;
  padding: 0 16px;
  border-bottom: 1px solid var(--mux-line);
  -webkit-app-region: drag;
}

.mux-app.is-native .mux-brand {
  padding-left: 78px;
}

.mux-mark {
  display: grid;
  grid-template-columns: repeat(2, 7px);
  gap: 3px;
  width: 24px;
  height: 24px;
  place-content: center;
  background: var(--mux-accent);
  border-radius: 4px;
  transform: rotate(-3deg);
}

.mux-mark span {
  width: 7px;
  height: 15px;
  background: #11120f;
}

.mux-brand h1,
.mux-brand p {
  margin: 0;
}

.mux-brand h1 {
  font: 700 13px/1.15 "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
  letter-spacing: 0.08em;
}

.mux-brand p {
  margin-top: 3px;
  color: #6e7167;
  font: 600 8px/1.1 "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
  letter-spacing: 0.18em;
}

.mux-local-badge {
  margin-left: auto;
  padding: 3px 5px;
  color: var(--mux-accent);
  background: rgb(215 255 100 / 8%);
  border: 1px solid rgb(215 255 100 / 24%);
  border-radius: 3px;
  font: 700 8px/1 "IBM Plex Mono", monospace;
  letter-spacing: 0.08em;
}

.mux-search {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  margin: 14px 12px 10px;
  padding: 8px 9px;
  background: #191a16;
  border: 1px solid #2c2e27;
  border-radius: 7px;
}

.mux-search:focus-within {
  border-color: #626758;
}

.mux-search svg {
  width: 16px;
  fill: none;
  stroke: #696c62;
  stroke-width: 1.4;
}

.mux-search input {
  min-width: 0;
  padding: 0;
  color: var(--mux-text);
  background: transparent;
  border: 0;
  outline: 0;
  font-size: 12px;
}

.mux-search input::placeholder {
  color: #696c62;
}

.mux-search kbd {
  padding: 2px 4px;
  color: #686b61;
  background: #22231e;
  border: 1px solid #30322b;
  border-radius: 3px;
  font: 500 9px/1 "IBM Plex Mono", monospace;
}

.mux-task-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 15px;
  color: #686b61;
  font: 700 9px/1 "IBM Plex Mono", monospace;
  letter-spacing: 0.14em;
}

.mux-task-heading button {
  color: #73776b;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.mux-task-list {
  min-height: 0;
  padding: 0 8px 16px;
  overflow-y: auto;
}

.mux-task-group h2 {
  margin: 12px 7px 5px;
  overflow: hidden;
  color: #65685f;
  font: 600 10px/1.3 "IBM Plex Mono", monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-task-row {
  display: grid;
  grid-template-columns: 9px minmax(0, 1fr) auto;
  width: 100%;
  align-items: center;
  gap: 7px;
  padding: 8px 8px;
  text-align: left;
  color: #d4d4cc;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}

.mux-task-row:hover,
.mux-task-row.is-open {
  background: #1a1b17;
  border-color: #262820;
}

.mux-task-state {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #4d5048;
}

.mux-task-row.is-running .mux-task-state {
  background: var(--mux-accent);
  box-shadow: 0 0 7px rgb(215 255 100 / 45%);
}

.mux-task-row.needs-input .mux-task-state {
  background: #ffb86b;
  box-shadow: 0 0 7px rgb(255 184 107 / 38%);
}

.mux-task-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.mux-task-copy strong,
.mux-task-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-task-copy strong {
  font-size: 11px;
  font-weight: 570;
}

.mux-task-copy small {
  color: #666960;
  font-size: 9px;
}

.mux-open-indicator {
  color: var(--mux-accent);
  font-size: 8px;
}

.mux-empty-list,
.mux-list-error {
  margin: 18px 10px;
  color: #73766d;
  font-size: 11px;
}

.mux-list-error {
  color: #ff9e8a;
}

.mux-sidebar-footer {
  display: flex;
  justify-content: space-between;
  padding: 10px 13px;
  color: #5f6259;
  border-top: 1px solid var(--mux-line);
  font: 500 8px/1 "IBM Plex Mono", monospace;
}

.mux-sidebar-footer i {
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-right: 4px;
  background: var(--mux-accent);
  border-radius: 999px;
}

.mux-main {
  display: grid;
  grid-template-rows: 52px minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
}

.mux-titlebar {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  min-width: 0;
  background: #12130f;
  border-bottom: 1px solid var(--mux-line);
  -webkit-app-region: drag;
}

.mux-workspace-tabs,
.mux-global-actions {
  display: flex;
  align-items: center;
  min-width: 0;
  -webkit-app-region: no-drag;
}

.mux-workspace-tabs {
  gap: 3px;
  padding: 0 9px;
  overflow-x: auto;
}

.mux-workspace-tab {
  position: relative;
  display: flex;
  align-items: center;
  height: 33px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 5px;
}

.mux-workspace-tab.is-active {
  background: #1e2019;
  border-color: #303229;
}

.mux-workspace-tab > button:first-of-type {
  height: 100%;
  padding: 0 10px;
  color: #8c8f84;
  background: transparent;
  border: 0;
  cursor: pointer;
  font: 600 10px/1 "IBM Plex Mono", monospace;
}

.mux-workspace-tab.is-active > button:first-of-type {
  color: #ededE5;
}

.mux-workspace-tab button span {
  margin-left: 6px;
  color: #61645a;
  font-size: 8px;
}

.mux-workspace-tab input {
  width: 110px;
  margin: 0 7px;
  padding: 4px 5px;
  color: var(--mux-text);
  background: #0d0e0b;
  border: 1px solid var(--mux-accent);
  border-radius: 3px;
  outline: 0;
  font: 600 10px/1 "IBM Plex Mono", monospace;
}

.mux-tab-close,
.mux-add-workspace {
  color: #74776d;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.mux-tab-close {
  padding: 0 7px 1px 0;
}

.mux-add-workspace {
  width: 28px;
  height: 28px;
  font-size: 17px;
}

.mux-global-actions {
  gap: 12px;
  flex: 0 0 auto;
  padding: 0 12px;
}

.mux-shortcut-hint {
  color: #5f6258;
  font: 500 8px/1 "IBM Plex Mono", monospace;
}

.mux-global-actions button {
  padding: 7px 10px;
  color: #11120f;
  background: var(--mux-accent);
  border: 0;
  border-radius: 4px;
  cursor: pointer;
  font: 750 9px/1 "IBM Plex Mono", monospace;
  letter-spacing: 0.06em;
}

.mux-canvas {
  min-width: 0;
  min-height: 0;
  padding: 5px;
  overflow: hidden;
  background: #080907;
}

@media (max-width: 900px) {
  .mux-app {
    grid-template-columns: 220px minmax(0, 1fr);
  }

  .mux-shortcut-hint {
    display: none;
  }
}
</style>
