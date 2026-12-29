<template>
  <!-- Segmented activation-code entry: CPP prefix + 3 groups of 4 boxes.
       State is a 12-slot array WITH holes: deleting a middle char never
       shifts the rest left, illegal chars are ignored (original kept),
       pasting/typing a whole code (CPP prefix included) fills from slot 0. -->
  <div class="code-input" :class="{ 'is-complete': complete }">
    <span class="code-prefix">CPP</span>
    <template v-for="g in 3" :key="g">
      <span class="code-sep">–</span>
      <span class="code-group">
        <input
          v-for="i in 4"
          :key="i"
          ref="boxes"
          class="code-box"
          :value="chars[(g - 1) * 4 + (i - 1)]"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          :aria-label="`激活码第 ${(g - 1) * 4 + i} 位`"
          @input="onInput((g - 1) * 4 + (i - 1), $event)"
          @keydown="onKeydown((g - 1) * 4 + (i - 1), $event)"
          @paste.prevent="onPaste"
          @focus="($event.target as HTMLInputElement).select()"
        />
      </span>
    </template>
    <span v-if="complete" class="code-done"><CheckIcon :size="14" /></span>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { CheckIcon } from '@animateicons/vue/lucide';

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [string] }>();

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const boxes = ref<HTMLInputElement[]>([]);

/** Parse an external value into 12 slots (holes preserved when positional). */
function parse(raw: string): string[] {
  const s = (raw || '').toUpperCase();
  // Our own emitted format keeps holes as '_': CPP-AB__-C___-____
  const positional = s.match(/^CPP-([A-Z0-9_]{4})-([A-Z0-9_]{4})-([A-Z0-9_]{4})$/);
  if (positional) {
    return (positional[1] + positional[2] + positional[3])
      .split('')
      .map((c) => (c !== '_' && ALPHABET.includes(c) ? c : ''));
  }
  let compact = s.replace(/[^A-Z0-9]/g, '');
  if (compact.startsWith('CPP')) compact = compact.slice(3);
  compact = compact.split('').filter((c) => ALPHABET.includes(c)).slice(0, 12).join('');
  return Array.from({ length: 12 }, (_, i) => compact[i] || '');
}

const chars = ref<string[]>(parse(props.modelValue));
const complete = computed(() => chars.value.every(Boolean));
let lastEmitted: string | null = null;

function emitChars(next: string[]) {
  chars.value = next;
  if (next.every((c) => !c)) {
    lastEmitted = '';
    emit('update:modelValue', '');
    return;
  }
  // Holes stay as '_' so positions survive the round-trip through v-model;
  // a complete code is exactly CPP-XXXX-XXXX-XXXX.
  const group = (from: number) => next.slice(from, from + 4).map((c) => c || '_').join('');
  lastEmitted = `CPP-${group(0)}-${group(4)}-${group(8)}`;
  emit('update:modelValue', lastEmitted);
}

// External resets / programmatic sets only; ignore our own emitted value.
watch(
  () => props.modelValue,
  (v) => {
    if (v === lastEmitted) return;
    chars.value = parse(v);
  },
);

function focusBox(i: number) {
  boxes.value[Math.max(0, Math.min(11, i))]?.focus();
}

/** Clean a typed/pasted chunk: strip CPP prefix on multi-char input, drop illegal chars. */
function cleanChunk(raw: string): string[] {
  let s = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length > 3 && s.startsWith('CPP')) s = s.slice(3);
  return s.split('').filter((c) => ALPHABET.includes(c));
}

function fillFrom(start: number, valid: string[]) {
  const next = [...chars.value];
  valid.slice(0, 12 - start).forEach((c, k) => { next[start + k] = c; });
  emitChars(next);
  focusBox(start + valid.length);
}

function onInput(i: number, e: Event) {
  const el = e.target as HTMLInputElement;
  const valid = cleanChunk(el.value);
  if (!valid.length) {
    // Illegal char (e.g. I/L/O/0/1 or symbols): ignore it, keep the original char.
    el.value = chars.value[i];
    return;
  }
  // A whole code typed/autofilled into any box fills from the first slot.
  if (valid.length >= 12) {
    emitChars(valid.slice(0, 12));
    focusBox(11);
    return;
  }
  fillFrom(i, valid);
}

function onKeydown(i: number, e: KeyboardEvent) {
  if (e.key === 'Backspace') {
    e.preventDefault();
    const next = [...chars.value];
    if (next[i]) {
      next[i] = ''; // hole stays, nothing shifts left
      emitChars(next);
    } else if (i > 0) {
      next[i - 1] = '';
      emitChars(next);
      focusBox(i - 1);
    }
  } else if (e.key === 'Delete') {
    e.preventDefault();
    if (chars.value[i]) {
      const next = [...chars.value];
      next[i] = '';
      emitChars(next);
    }
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    focusBox(i - 1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    focusBox(i + 1);
  }
}

function onPaste(e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text') || '';
  const valid = cleanChunk(text).slice(0, 12);
  if (!valid.length) return;
  const next = Array.from({ length: 12 }, (_, i) => valid[i] || '');
  emitChars(next);
  const firstEmpty = next.findIndex((c) => !c);
  focusBox(firstEmpty === -1 ? 11 : firstEmpty);
}
</script>
