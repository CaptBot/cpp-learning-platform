<template>
  <Teleport to="body">
    <div v-if="open" class="palette-overlay" @click.self="close">
      <div class="palette" role="dialog" aria-modal="true" aria-label="全局搜索">
        <div class="palette-input-row">
          <SearchIcon :size="18" class="palette-search-icon" />
          <input
            ref="inputEl"
            v-model="query"
            class="palette-input"
            type="text"
            placeholder="搜索课时、练习题、知识点…"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="chooseActive"
            @keydown.esc.prevent="close"
          />
          <kbd class="palette-kbd">Esc</kbd>
        </div>
        <div class="palette-body">
          <p v-if="loading" class="palette-empty">搜索中…</p>
          <div v-else-if="searchError" class="palette-empty palette-error">
            <p>{{ searchError }}</p>
            <button class="palette-retry" @click="runSearch(query.trim())">重试搜索</button>
          </div>
          <p v-else-if="query.trim() && flat.length === 0" class="palette-empty">
            没有找到「{{ query.trim() }}」相关内容，换个关键词试试。
          </p>
          <template v-else>
            <div v-for="group in groups" :key="group.label" class="palette-group">
              <div class="palette-group-label">{{ group.label }}</div>
              <button
                v-for="item in group.items"
                :key="item.key"
                class="palette-item"
                :class="{ 'is-active': flat[activeIndex]?.key === item.key }"
                @mouseenter="activeIndex = flat.findIndex((f) => f.key === item.key)"
                @click="go(item)"
              >
                <component :is="item.icon" :size="16" class="palette-item-icon" />
                <span class="palette-item-main">
                  <span class="palette-item-title">{{ item.title }}</span>
                  <span v-if="item.sub" class="palette-item-sub">{{ item.sub }}</span>
                </span>
                <span class="palette-item-enter">↵</span>
              </button>
            </div>
          </template>
        </div>
        <div class="palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 打开</span>
          <span><kbd>Ctrl/⌘ K</kbd> 搜索</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { BookOpenIcon, CodeXmlIcon, GraduationCapIcon, HouseIcon, ListChecksIcon, RouteIcon, SearchIcon, SettingsIcon } from '@animateicons/vue/lucide';
import api from '../api';
import { useAuthStore } from '../stores/auth';

interface Item { key: string; title: string; sub?: string; path: string; icon: any }
interface Group { label: string; items: Item[] }

const router = useRouter();
const open = ref(false);
const query = ref('');
const loading = ref(false);
const activeIndex = ref(0);
const inputEl = ref<HTMLInputElement>();
const results = ref<{ lessons: any[]; problems: any[]; knowledge: any[] }>({ lessons: [], problems: [], knowledge: [] });
const quickLessons = ref<Item[]>([]);
const searchError = ref('');
let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let searchSeq = 0;

const auth = useAuthStore();
// 管理后台入口只对管理员显示，学生看不到。
const quickPages = computed<Item[]>(() => {
  const pages: Item[] = [
    { key: 'page-home', title: '首页', path: '/', icon: HouseIcon },
    { key: 'page-path', title: '学习路线', path: '/path', icon: RouteIcon },
  ];
  if (auth.user?.role === 'admin')
    pages.push({ key: 'page-admin', title: '管理后台', path: '/admin', icon: SettingsIcon });
  return pages;
});

const groups = computed<Group[]>(() => {
  if (!query.value.trim()) {
    const g: Group[] = [{ label: '快速前往', items: quickPages.value }];
    if (quickLessons.value.length) g.push({ label: '从这里开始', items: quickLessons.value });
    return g;
  }
  const g: Group[] = [];
  if (results.value.lessons.length)
    g.push({
      label: '课时',
      items: results.value.lessons.map((l) => ({
        key: 'lesson-' + l.slug, title: l.title,
        sub: [l.course_title, l.chapter_title].filter(Boolean).join(' · '),
        path: '/lesson/' + l.slug, icon: BookOpenIcon,
      })),
    });
  if (results.value.problems.length)
    g.push({
      label: '练习题',
      items: results.value.problems.map((p) => ({
        key: 'problem-' + p.slug, title: p.title,
        sub: ({ fill: '填空', fix: '纠错', code: '独立编程' } as any)[p.type] || p.type,
        path: p.lesson_slug ? `/lesson/${p.lesson_slug}?problem=${encodeURIComponent(p.slug)}` : '/path', icon: CodeXmlIcon,
      })),
    });
  if (results.value.knowledge.length)
    g.push({
      label: '知识点',
      items: results.value.knowledge.map((k) => ({
        key: 'kp-' + k.slug, title: k.title,
        path: k.lesson_slug ? '/lesson/' + k.lesson_slug : '/path', icon: GraduationCapIcon,
      })),
    });
  return g;
});
const flat = computed<Item[]>(() => groups.value.flatMap((g) => g.items));

async function runSearch(term: string) {
  if (!term) return;
  const seq = ++searchSeq;
  loading.value = true;
  searchError.value = '';
  try {
    const { data } = await api.get('/search', { params: { q: term } });
    if (seq !== searchSeq) return;
    results.value = {
      lessons: data.lessons || [],
      problems: data.problems || [],
      knowledge: data.knowledge || [],
    };
  } catch (e: any) {
    if (seq !== searchSeq) return;
    // 报错与「无结果」是两种状态：清结果但显示错误态，而不是假装没搜到。
    results.value = { lessons: [], problems: [], knowledge: [] };
    searchError.value = e?.response?.data?.message || '搜索失败，请检查网络后重试。';
  } finally {
    if (seq === searchSeq) loading.value = false;
  }
}
watch(query, (v) => {
  activeIndex.value = 0;
  searchError.value = '';
  if (debounceTimer) clearTimeout(debounceTimer);
  const term = v.trim();
  if (!term) { searchSeq += 1; results.value = { lessons: [], problems: [], knowledge: [] }; loading.value = false; return; }
  loading.value = true;
  debounceTimer = setTimeout(() => runSearch(term), 200);
});

function move(delta: number) {
  if (!flat.value.length) return;
  activeIndex.value = (activeIndex.value + delta + flat.value.length) % flat.value.length;
  nextTick(() => {
    document.querySelector('.palette-item.is-active')?.scrollIntoView({ block: 'nearest' });
  });
}
function go(item: Item) {
  close();
  router.push(item.path);
}
function chooseActive() {
  const item = flat.value[activeIndex.value];
  if (item) go(item);
}
async function loadQuickLessons() {
  if (quickLessons.value.length) return;
  try {
    // 动态取第一门课程，不写死 lv0。
    const courses = (await api.get('/courses')).data;
    if (!Array.isArray(courses) || !courses.length) return;
    const { data } = await api.get('/courses/' + courses[0].slug);
    const lessons = (data.chapters || []).flatMap((ch: any) => ch.lessons || []).slice(0, 5);
    quickLessons.value = lessons.map((l: any) => ({
      key: 'quick-' + l.slug, title: l.title, sub: data.title || '课时', path: '/lesson/' + l.slug, icon: ListChecksIcon,
    }));
  } catch { /* quick links still work without lessons */ }
}
async function openPalette() {
  await auth.restore();
  if (!auth.user) { router.push({ path: '/login', query: { redirect: '/path' } }); return; }
  open.value = true;
  searchError.value = '';
  query.value = '';
  activeIndex.value = 0;
  loadQuickLessons();
  nextTick(() => inputEl.value?.focus());
}
function close() { open.value = false; }
function onGlobalKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (open.value) close(); else openPalette();
  } else if (e.key === 'Escape' && open.value) {
    close();
  }
}
onMounted(() => window.addEventListener('keydown', onGlobalKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey));
defineExpose({ open: openPalette });
</script>
