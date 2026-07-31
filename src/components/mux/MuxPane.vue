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
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2.5" y="3" width="13" height="12" rx="1.5" />
            <path d="M9 3v12" />
          </svg>
        </button>
        <button type="button" title="Split down" aria-label="Split down" @click.stop="emit('split', pane.id, 'vertical')">
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2.5" y="3" width="13" height="12" rx="1.5" />
            <path d="M2.5 9h13" />
          </svg>
        </button>
        <button type="button" :title="zoomed ? 'Restore panes' : 'Zoom pane'" :aria-label="zoomed ? 'Restore panes' : 'Zoom pane'" @click.stop="emit('zoom', pane.id)">
          <svg v-if="!zoomed" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M6.5 3H3v3.5M11.5 3H15v3.5M6.5 15H3v-3.5M11.5 15H15v-3.5" />
          </svg>
          <svg v-else viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 6.5h3.5V3M15 6.5h-3.5V3M3 11.5h3.5V15M15 11.5h-3.5V15" />
          </svg>
        </button>
        <button type="button" title="Close pane" aria-label="Close pane" :disabled="!canClose" @click.stop="emit('close', pane.id)">
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="m5 5 8 8M13 5l-8 8" />
          </svg>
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
  grid-template-rows: 42px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #111210;
  border: 1px solid transparent;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

.mux-pane.is-focused {
  border-color: #d7ff64;
  box-shadow: inset 0 0 0 1px rgb(215 255 100 / 22%);
}

.mux-pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
  padding: 0 8px 0 12px;
  background: #191a17;
  border-bottom: 1px solid #2b2c27;
}

.mux-pane-identity {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.mux-pane-status {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 999px;
  background: #65675f;
}

.mux-pane-status.is-running {
  background: #d7ff64;
  box-shadow: 0 0 9px rgb(215 255 100 / 56%);
  animation: mux-pulse 1.7s ease-in-out infinite;
}

.mux-pane-status.is-waiting {
  background: #ffb86b;
  box-shadow: 0 0 9px rgb(255 184 107 / 48%);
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
  color: #f3f2eb;
  font: 600 12px/1.2 "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
}

.mux-pane-meta {
  color: #777a70;
  font: 500 10px/1.2 Inter, ui-sans-serif, system-ui, sans-serif;
}

.mux-pane-actions {
  display: flex;
  gap: 2px;
  flex: 0 0 auto;
}

.mux-pane-actions button {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  padding: 0;
  color: #8e9187;
  background: transparent;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}

.mux-pane-actions button:hover:not(:disabled) {
  color: #f6f5ed;
  background: #2a2c26;
}

.mux-pane-actions button:disabled {
  opacity: 0.25;
  cursor: default;
}

.mux-pane-actions svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
}

.mux-pane-frame {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: #fff;
  border: 0;
}

@keyframes mux-pulse {
  50% { opacity: 0.42; }
}
</style>
