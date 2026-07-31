<template>
  <article
    class="mux-pane"
    :class="{
      'is-focused': focused,
      'is-busy': thread?.inProgress,
      'needs-input': Boolean(thread?.pendingRequestState),
    }"
    @pointerdown.capture="emit('focus', pane.id)"
    @dragover.prevent
    @drop="onDrop"
  >
    <header class="mux-pane-header">
      <div class="mux-pane-identity">
        <span class="mux-pane-status" :class="statusClass" aria-hidden="true" />
        <div class="mux-pane-title-wrap">
          <strong class="mux-pane-title">{{ thread?.title || 'New task' }}</strong>
          <span class="mux-pane-meta">{{ metaLabel }}</span>
        </div>
      </div>

      <div class="mux-pane-actions">
        <button type="button" title="Split right" aria-label="Split right" @click.stop="emit('split', pane.id, 'horizontal')">
          <IconTablerLayoutSidebar aria-hidden="true" />
        </button>
        <button type="button" title="Split down" aria-label="Split down" @click.stop="emit('split', pane.id, 'vertical')">
          <IconTablerLayoutSidebar class="is-rows" aria-hidden="true" />
        </button>
        <button type="button" :title="zoomed ? 'Restore panes' : 'Zoom pane'" :aria-label="zoomed ? 'Restore panes' : 'Zoom pane'" @click.stop="emit('zoom', pane.id)">
          <IconTablerMaximize v-if="!zoomed" aria-hidden="true" />
          <IconTablerMinimize v-else aria-hidden="true" />
        </button>
        <button type="button" title="Close pane" aria-label="Close pane" :disabled="!canClose" @click.stop="emit('close', pane.id)">
          <IconTablerX aria-hidden="true" />
        </button>
      </div>
    </header>

    <iframe
      class="mux-pane-frame"
      :src="frameSrc"
      :title="thread ? `Codex task: ${thread.title}` : 'New Codex task'"
      allow="clipboard-read; clipboard-write"
    />
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import IconTablerLayoutSidebar from '../icons/IconTablerLayoutSidebar.vue'
import IconTablerMaximize from '../icons/IconTablerMaximize.vue'
import IconTablerMinimize from '../icons/IconTablerMinimize.vue'
import IconTablerX from '../icons/IconTablerX.vue'
import type { UiThread } from '../../types/codex'
import type { PaneNode, SplitDirection } from '../../mux/workspace'

const props = defineProps<{
  pane: PaneNode
  thread: UiThread | null
  focused: boolean
  zoomed: boolean
  canClose: boolean
}>()

const emit = defineEmits<{
  focus: [paneId: string]
  split: [paneId: string, direction: SplitDirection]
  zoom: [paneId: string]
  close: [paneId: string]
  assign: [paneId: string, threadId: string]
}>()

const frameSrc = computed(() => {
  const query = new URLSearchParams({
    view: 'task',
    paneId: props.pane.id,
  })
  const route = props.pane.threadId
    ? `/thread/${encodeURIComponent(props.pane.threadId)}`
    : '/'
  return `/index.html?${query.toString()}#${route}`
})

const statusClass = computed(() => {
  if (props.thread?.pendingRequestState) return 'is-waiting'
  if (props.thread?.inProgress) return 'is-running'
  return 'is-idle'
})

const metaLabel = computed(() => {
  if (!props.thread) return 'Choose a folder and start'
  if (props.thread.pendingRequestState === 'approval') return 'Approval needed'
  if (props.thread.pendingRequestState === 'response') return 'Answer needed'
  if (props.thread.inProgress) return 'Working'
  return props.thread.projectName || 'Projectless'
})

function onDrop(event: DragEvent): void {
  const threadId = event.dataTransfer?.getData('application/x-codex-thread')
  if (!threadId) return
  emit('assign', props.pane.id, threadId)
}
</script>

<style scoped>
.mux-pane {
  position: relative;
  display: grid;
  grid-template-rows: 46px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #181818;
  border: 1px solid rgb(255 255 255 / 7%);
  border-radius: 8px;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

.mux-pane.is-focused {
  border-color: rgb(255 255 255 / 24%);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 5%);
}

.mux-pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  padding: 0 8px 0 13px;
  background: #181818;
  border-bottom: 1px solid rgb(255 255 255 / 8%);
}

.mux-pane-identity {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mux-pane-status {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 999px;
  background: rgb(255 255 255 / 24%);
}

.mux-pane-status.is-running {
  background: #8ab4f8;
  animation: mux-pulse 1.7s ease-in-out infinite;
}

.mux-pane-status.is-waiting {
  background: #e7ad62;
}

.mux-pane-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.mux-pane-title,
.mux-pane-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mux-pane-title {
  color: rgb(255 255 255 / 90%);
  font: 500 12px/1.25 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
  letter-spacing: -0.005em;
}

.mux-pane-meta {
  color: rgb(255 255 255 / 42%);
  font: 400 11px/1.25 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
}

.mux-pane-actions {
  display: flex;
  gap: 1px;
  flex: 0 0 auto;
}

.mux-pane-actions button {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  color: rgb(255 255 255 / 46%);
  background: transparent;
  border: 0;
  border-radius: 7px;
  cursor: pointer;
}

.mux-pane-actions button:hover:not(:disabled) {
  color: rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 7%);
}

.mux-pane-actions button:disabled {
  opacity: 0.25;
  cursor: default;
}

.mux-pane-actions svg {
  width: 15px;
  height: 15px;
}

.mux-pane-actions svg.is-rows {
  transform: rotate(90deg);
}

.mux-pane-frame {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: #181818;
  border: 0;
}

@keyframes mux-pulse {
  50% { opacity: 0.42; }
}
</style>
