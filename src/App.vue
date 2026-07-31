<template>
  <div class="mux-app" :class="{ 'is-native': isNative }">
    <aside class="mux-sidebar">
      <header class="mux-brand">
        <img class="mux-brand-icon" :src="muxIconUrl" alt="" aria-hidden="true" />
        <div class="mux-brand-copy">
          <h1>Codex Mux</h1>
          <p>Multiplexer</p>
        </div>
        <span class="mux-local-badge">Local</span>
      </header>

      <button class="mux-new-task" type="button" @click="showNewTask">
        <IconTablerFilePencil aria-hidden="true" />
        <span>New task</span>
      </button>

      <div class="mux-search">
        <IconTablerSearch aria-hidden="true" />
        <input v-model="searchQuery" type="search" placeholder="Find a task" aria-label="Find a task" />
        <kbd>⌘K</kbd>
      </div>

      <div class="mux-task-heading">
        <span>Tasks</span>
        <button type="button" title="Refresh tasks" aria-label="Refresh tasks" @click="void loadThreads()">
          <IconTablerRefresh aria-hidden="true" />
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
        <span><i class="is-online" /> Connected</span>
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
            <IconTablerPlus aria-hidden="true" />
          </button>
        </nav>

        <div class="mux-global-actions">
          <span class="mux-shortcut-hint">⌘D split right · ⇧⌘D split down</span>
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
import muxIconUrl from '../build-resources/icon.svg?url'
import IconTablerFilePencil from './components/icons/IconTablerFilePencil.vue'
import IconTablerPlus from './components/icons/IconTablerPlus.vue'
import IconTablerRefresh from './components/icons/IconTablerRefresh.vue'
import IconTablerSearch from './components/icons/IconTablerSearch.vue'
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
  --mux-bg: #0d0d0d;
  --mux-sidebar: #171717;
  --mux-surface: #181818;
  --mux-surface-hover: #212121;
  --mux-surface-active: #242424;
  --mux-line: rgb(255 255 255 / 8%);
  --mux-line-strong: rgb(255 255 255 / 16%);
  --mux-text: rgb(255 255 255 / 92%);
  --mux-text-secondary: rgb(255 255 255 / 62%);
  --mux-muted: rgb(255 255 255 / 42%);
  --mux-faint: rgb(255 255 255 / 28%);
  --mux-running: #8ab4f8;
  --mux-waiting: #e7ad62;
  display: grid;
  grid-template-columns: 276px minmax(0, 1fr);
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  color: var(--mux-text);
  background: var(--mux-bg);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
  font-size: 13px;
  -webkit-font-smoothing: antialiased;
}

.mux-sidebar {
  display: grid;
  grid-template-rows: 58px auto auto auto minmax(0, 1fr) auto;
  min-height: 0;
  background: var(--mux-sidebar);
  border-right: 1px solid var(--mux-line);
}

.mux-state-loading {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  color: var(--mux-muted);
  font-size: 12px;
}

.mux-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 0 13px;
  -webkit-app-region: drag;
}

.mux-app.is-native .mux-brand {
  padding-left: 76px;
}

.mux-brand-icon {
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  border-radius: 7px;
  filter: grayscale(1) brightness(1.8);
  opacity: 0.88;
}

.mux-brand-copy {
  min-width: 0;
}

.mux-brand h1,
.mux-brand p {
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-brand h1 {
  color: var(--mux-text);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.01em;
}

.mux-brand p {
  margin-top: 1px;
  color: var(--mux-muted);
  font-size: 10px;
  line-height: 1.2;
}

.mux-local-badge {
  margin-left: auto;
  padding: 3px 7px;
  color: var(--mux-muted);
  background: rgb(255 255 255 / 4%);
  border: 1px solid var(--mux-line);
  border-radius: 999px;
  font-size: 10px;
  font-weight: 500;
}

.mux-new-task {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 34px;
  margin: 5px 10px 3px;
  padding: 0 10px;
  color: var(--mux-text);
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  font: inherit;
  font-weight: 500;
}

.mux-new-task:hover {
  background: var(--mux-surface-hover);
}

.mux-new-task:focus-visible {
  border-color: var(--mux-line-strong);
  outline: none;
}

.mux-new-task svg {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  color: var(--mux-text-secondary);
}

.mux-search {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  margin: 3px 10px 6px;
  padding: 0 9px;
  background: rgb(255 255 255 / 4%);
  border: 1px solid transparent;
  border-radius: 8px;
  transition: background 120ms ease, border-color 120ms ease;
}

.mux-search:focus-within {
  background: rgb(255 255 255 / 5%);
  border-color: var(--mux-line-strong);
}

.mux-search svg {
  width: 16px;
  height: 16px;
  color: var(--mux-muted);
}

.mux-search input {
  min-width: 0;
  padding: 0;
  color: var(--mux-text);
  background: transparent;
  border: 0;
  outline: 0;
  font: inherit;
  font-size: 12px;
}

.mux-search input::placeholder {
  color: var(--mux-muted);
}

.mux-search kbd {
  padding: 2px 5px;
  color: var(--mux-faint);
  background: rgb(255 255 255 / 4%);
  border: 1px solid var(--mux-line);
  border-radius: 4px;
  font: 500 9px/1.1 "SFMono-Regular", Consolas, monospace;
}

.mux-task-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 31px;
  padding: 5px 13px 3px 15px;
  color: var(--mux-muted);
  font-size: 11px;
  font-weight: 500;
}

.mux-task-heading button {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  padding: 0;
  color: var(--mux-muted);
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.mux-task-heading button:hover {
  color: var(--mux-text-secondary);
  background: var(--mux-surface-hover);
}

.mux-task-heading svg {
  width: 14px;
  height: 14px;
}

.mux-task-list {
  min-height: 0;
  padding: 0 7px 14px;
  overflow-y: auto;
  scrollbar-color: rgb(255 255 255 / 14%) transparent;
  scrollbar-width: thin;
}

.mux-task-group h2 {
  margin: 11px 9px 4px;
  overflow: hidden;
  color: var(--mux-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-task-row {
  display: grid;
  grid-template-columns: 7px minmax(0, 1fr) auto;
  width: 100%;
  align-items: center;
  gap: 8px;
  min-height: 45px;
  padding: 6px 8px;
  text-align: left;
  color: var(--mux-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: background 100ms ease, color 100ms ease;
}

.mux-task-row:hover {
  color: var(--mux-text);
  background: var(--mux-surface-hover);
}

.mux-task-row.is-open {
  color: var(--mux-text);
  background: var(--mux-surface-active);
}

.mux-task-state {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: rgb(255 255 255 / 22%);
}

.mux-task-row.is-running .mux-task-state {
  background: var(--mux-running);
}

.mux-task-row.needs-input .mux-task-state {
  background: var(--mux-waiting);
}

.mux-task-copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.mux-task-copy strong,
.mux-task-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-task-copy strong {
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: -0.005em;
}

.mux-task-copy small {
  color: var(--mux-muted);
  font-size: 10px;
  line-height: 1.3;
}

.mux-open-indicator {
  color: var(--mux-muted);
  font-size: 7px;
}

.mux-empty-list,
.mux-list-error {
  margin: 18px 10px;
  color: var(--mux-muted);
  font-size: 12px;
}

.mux-list-error {
  color: #f3a39a;
}

.mux-sidebar-footer {
  display: flex;
  min-height: 35px;
  align-items: center;
  justify-content: space-between;
  padding: 0 13px;
  color: var(--mux-faint);
  border-top: 1px solid var(--mux-line);
  font-size: 10px;
}

.mux-sidebar-footer i {
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-right: 4px;
  background: #78b98b;
  border-radius: 999px;
}

.mux-main {
  display: grid;
  grid-template-rows: 48px minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
}

.mux-titlebar {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  min-width: 0;
  background: var(--mux-surface);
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
  gap: 2px;
  padding: 0 8px;
  overflow-x: auto;
}

.mux-workspace-tab {
  position: relative;
  display: flex;
  align-items: center;
  height: 30px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
}

.mux-workspace-tab.is-active {
  background: var(--mux-surface-active);
  border-color: var(--mux-line);
}

.mux-workspace-tab > button:first-of-type {
  height: 100%;
  padding: 0 9px;
  color: var(--mux-muted);
  background: transparent;
  border: 0;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 500;
}

.mux-workspace-tab.is-active > button:first-of-type {
  color: var(--mux-text);
}

.mux-workspace-tab button span {
  margin-left: 6px;
  color: var(--mux-muted);
  font-size: 10px;
}

.mux-workspace-tab input {
  width: 110px;
  margin: 0 7px;
  padding: 4px 6px;
  color: var(--mux-text);
  background: #101010;
  border: 1px solid var(--mux-line-strong);
  border-radius: 5px;
  outline: 0;
  font: inherit;
  font-size: 11px;
}

.mux-tab-close,
.mux-add-workspace {
  color: var(--mux-muted);
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.mux-tab-close {
  padding: 0 7px 1px 0;
  font-size: 15px;
}

.mux-add-workspace {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
}

.mux-add-workspace:hover,
.mux-tab-close:hover {
  color: var(--mux-text-secondary);
  background: var(--mux-surface-hover);
}

.mux-add-workspace svg {
  width: 15px;
  height: 15px;
}

.mux-global-actions {
  flex: 0 0 auto;
  padding: 0 12px;
}

.mux-shortcut-hint {
  color: var(--mux-faint);
  font: 500 9px/1 "SFMono-Regular", Consolas, monospace;
}

.mux-canvas {
  min-width: 0;
  min-height: 0;
  padding: 6px;
  overflow: hidden;
  background: var(--mux-bg);
}

@media (max-width: 900px) {
  .mux-app {
    grid-template-columns: 232px minmax(0, 1fr);
  }

  .mux-shortcut-hint {
    display: none;
  }
}
</style>
