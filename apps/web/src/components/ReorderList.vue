<template>
  <div class="reorder-list">
    <div
      v-for="(item, index) in items"
      :key="item.id"
      class="reorder-row"
      :class="{
        'is-dragging': dragIndex === index,
        'drop-before': dropIndex === index && dropAfter === false,
        'drop-after': dropIndex === index && dropAfter === true,
      }"
      :draggable="dragEnabled === index"
      @dragstart.stop="onDragStart(index, $event)"
      @dragover.stop.prevent="onDragOver(index, $event)"
      @dragleave.stop="onDragLeave(index)"
      @drop.stop.prevent="onDrop(index)"
      @dragend.stop="resetDrag"
    >
      <span
        class="drag-handle"
        title="拖拽排序"
        @mousedown="onHandleDown(index)"
      ><GripVerticalIcon :size="16" /></span>
      <div class="reorder-main"><slot :item="item" :index="index" /></div>
      <span class="reorder-actions">
        <button class="icon-btn" :disabled="index === 0" title="上移" @click="move(index, -1)"><ArrowUpIcon :size="15" /></button>
        <button class="icon-btn" :disabled="index === items.length - 1" title="下移" @click="move(index, 1)"><ArrowDownIcon :size="15" /></button>
      </span>
    </div>
    <p v-if="!items.length" class="reorder-empty">暂无内容</p>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon } from '@animateicons/vue/lucide';

const props = defineProps<{ items: any[] }>();
const emit = defineEmits<{ (e: 'reorder', items: any[]): void }>();

const dragEnabled = ref(-1);
const dragIndex = ref(-1);
const dropIndex = ref(-1);
const dropAfter = ref(false);

function onDragStart(index: number, e: DragEvent) {
  dragIndex.value = index;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  }
}
function onDragOver(index: number, e: DragEvent) {
  if (dragIndex.value < 0) return;
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  dropIndex.value = index;
  dropAfter.value = e.clientY > rect.top + rect.height / 2;
}
function onDragLeave(index: number) {
  if (dropIndex.value === index) dropIndex.value = -1;
}
function onDrop(index: number) {
  const from = dragIndex.value;
  if (from < 0) return;
  let to = dropAfter.value ? index + 1 : index;
  const next = [...props.items];
  const [moved] = next.splice(from, 1);
  if (from < to) to -= 1;
  next.splice(to, 0, moved);
  resetDrag();
  if (to !== from) emit('reorder', next);
}
// 在手柄外松开鼠标时也要复位 draggable，否则整行一直可拖、
// 点选文字/按钮都会误触发拖拽。window mouseup 监听随组件卸载清理。
function onWindowMouseUp() {
  if (dragIndex.value < 0) dragEnabled.value = -1;
}
function onHandleDown(index: number) {
  dragEnabled.value = index;
  window.addEventListener('mouseup', onWindowMouseUp);
}
onBeforeUnmount(() => window.removeEventListener('mouseup', onWindowMouseUp));
function resetDrag() {
  dragIndex.value = -1;
  dropIndex.value = -1;
  dragEnabled.value = -1;
}
function move(index: number, delta: number) {
  const to = index + delta;
  if (to < 0 || to >= props.items.length) return;
  const next = [...props.items];
  [next[index], next[to]] = [next[to], next[index]];
  emit('reorder', next);
}
</script>
