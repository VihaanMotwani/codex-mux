<template>
  <MuxPane
    v-if="node.kind === 'pane'"
    :pane="node"
    :thread="node.threadId ? threadById[node.threadId] ?? null : null"
    :focused="focusedPaneId === node.id"
    :zoomed="zoomedPaneId === node.id"
    :can-close="paneCount > 1"
    @focus="emit('focus', $event)"
    @split="(paneId, direction) => emit('split', paneId, direction)"
    @zoom="emit('zoom', $event)"
    @close="emit('close', $event)"
    @assign="(paneId, threadId) => emit('assign', paneId, threadId)"
  />

  <section
    v-else
    ref="splitElement"
    class="mux-split"
    :class="`is-${node.direction}`"
  >
    <div class="mux-split-child" :style="{ flexBasis: `${node.ratio * 100}%` }">
      <MuxWorkspaceNode
        :node="node.children[0]"
        :thread-by-id="threadById"
        :focused-pane-id="focusedPaneId"
        :zoomed-pane-id="zoomedPaneId"
        :pane-count="paneCount"
        @focus="emit('focus', $event)"
        @split="(paneId, direction) => emit('split', paneId, direction)"
        @zoom="emit('zoom', $event)"
        @close="emit('close', $event)"
        @assign="(paneId, threadId) => emit('assign', paneId, threadId)"
        @resize="(splitId, ratio) => emit('resize', splitId, ratio)"
      />
    </div>
    <button
      class="mux-divider"
      type="button"
      :aria-label="node.direction === 'horizontal' ? 'Resize columns' : 'Resize rows'"
      @pointerdown="onDividerPointerDown"
    />
    <div class="mux-split-child" :style="{ flexBasis: `${(1 - node.ratio) * 100}%` }">
      <MuxWorkspaceNode
        :node="node.children[1]"
        :thread-by-id="threadById"
        :focused-pane-id="focusedPaneId"
        :zoomed-pane-id="zoomedPaneId"
        :pane-count="paneCount"
        @focus="emit('focus', $event)"
        @split="(paneId, direction) => emit('split', paneId, direction)"
        @zoom="emit('zoom', $event)"
        @close="emit('close', $event)"
        @assign="(paneId, threadId) => emit('assign', paneId, threadId)"
        @resize="(splitId, ratio) => emit('resize', splitId, ratio)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { UiThread } from '../../types/codex'
import type { SplitDirection, WorkspaceNode } from '../../mux/workspace'
import MuxPane from './MuxPane.vue'

const props = defineProps<{
  node: WorkspaceNode
  threadById: Record<string, UiThread>
  focusedPaneId: string
  zoomedPaneId: string | null
  paneCount: number
}>()

const emit = defineEmits<{
  focus: [paneId: string]
  split: [paneId: string, direction: SplitDirection]
  zoom: [paneId: string]
  close: [paneId: string]
  assign: [paneId: string, threadId: string]
  resize: [splitId: string, ratio: number]
}>()

const splitElement = ref<HTMLElement | null>(null)

function onDividerPointerDown(event: PointerEvent): void {
  if (props.node.kind !== 'split' || !splitElement.value) return
  event.preventDefault()
  const splitId = props.node.id
  const direction = props.node.direction
  const element = splitElement.value

  const onPointerMove = (moveEvent: PointerEvent) => {
    const bounds = element.getBoundingClientRect()
    const ratio = direction === 'horizontal'
      ? (moveEvent.clientX - bounds.left) / bounds.width
      : (moveEvent.clientY - bounds.top) / bounds.height
    emit('resize', splitId, ratio)
  }

  const onPointerUp = () => {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
  }

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
}
</script>

<style scoped>
.mux-split {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.mux-split.is-horizontal {
  flex-direction: row;
}

.mux-split.is-vertical {
  flex-direction: column;
}

.mux-split-child {
  min-width: 0;
  min-height: 0;
  flex-grow: 0;
  flex-shrink: 1;
  overflow: hidden;
}

.mux-divider {
  position: relative;
  z-index: 5;
  flex: 0 0 6px;
  padding: 0;
  background: #0d0d0d;
  border: 0;
}

.is-horizontal > .mux-divider {
  cursor: col-resize;
}

.is-vertical > .mux-divider {
  cursor: row-resize;
}

.mux-divider::after {
  content: "";
  position: absolute;
  background: rgb(255 255 255 / 8%);
  transition: background 120ms ease;
}

.is-horizontal > .mux-divider::after {
  inset: 0 2px;
}

.is-vertical > .mux-divider::after {
  inset: 2px 0;
}

.mux-divider:hover::after {
  background: rgb(255 255 255 / 22%);
}
</style>
