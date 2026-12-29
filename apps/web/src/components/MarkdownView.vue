<template>
  <div class="md-body" v-html="html"></div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '../utils/markdown';
const props = defineProps<{ source: string }>();
const html = computed(() => renderMarkdown(props.source || ''));
</script>
