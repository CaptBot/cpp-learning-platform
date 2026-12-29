<template><div ref="el" class="monaco-wrap"></div></template>
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
// @ts-ignore
self.MonacoEnvironment = {
  getWorker(_: string, label: string) {
    if (label === 'json') return new jsonWorker();
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
    if (label === 'typescript' || label === 'javascript') return new tsWorker();
    return new editorWorker();
  },
};
const props = defineProps<{ modelValue: string; fill?: boolean }>();
const emit = defineEmits(['update:modelValue']);
const el = ref<HTMLElement>();
let editor: monaco.editor.IStandaloneCodeEditor | null = null;
let raf = 0;

// 内容自适应高度：短程序不留大片黑区（最少约 6 行，最多约 14 行，超出走编辑器内部滚动）
// fill 模式（课堂满屏工作区）下高度由容器 CSS（视口 calc + flex 拉伸 + 240px 保底）决定，这里只做 layout，不改高度
function updateHeight() {
  if (!editor || !el.value) return;
  if (props.fill) { editor.layout(); return; }
  const lineHeight = editor.getOption(monaco.editor.EditorOption.lineHeight) || 19;
  const h = Math.min(Math.max(editor.getContentHeight(), lineHeight * 6), lineHeight * 14);
  el.value.style.height = `${h}px`;
  editor.layout();
}
// 页面滚动时 Monaco 不会自动重绘（ResizeObserver 只监听容器尺寸变化，
// 滚动不会触发），滚动后显式 layout 是“滚动后代码消失”的已知 workaround。
// automaticLayout 本就已开启，它不是缺失项。
function relayout() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    editor?.layout();
  });
}
onMounted(() => {
  editor = monaco.editor.create(el.value!, { value: props.modelValue, language: 'cpp', theme: 'vs-dark', automaticLayout: true, minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false });
  editor.onDidChangeModelContent(() => {
    emit('update:modelValue', editor!.getValue());
    updateHeight();
  });
  updateHeight();
  requestAnimationFrame(() => editor?.layout());
  window.addEventListener('scroll', relayout, { passive: true });
  window.addEventListener('resize', relayout);
});
watch(() => props.modelValue, (v) => { if (editor && editor.getValue() !== v) editor.setValue(v); });
onBeforeUnmount(() => {
  window.removeEventListener('scroll', relayout);
  window.removeEventListener('resize', relayout);
  if (raf) cancelAnimationFrame(raf);
  editor?.dispose();
});
defineExpose({ getValue: () => editor?.getValue() || '' });
</script>
