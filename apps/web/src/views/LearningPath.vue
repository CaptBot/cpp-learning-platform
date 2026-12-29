<template>
  <div class="page">
    <div class="page-head">
      <span class="eyebrow">系统学习路径</span>
      <h1>学习路线</h1>
      <p>按章节一步步走：每完成一课，进度自动保存，获得 10 XP。</p>
    </div>

    <div v-if="loading" class="path-loading">
      <div class="panel skeleton-summary">
        <el-skeleton animated>
          <template #template>
            <div style="display:flex;gap:24px;align-items:center;padding:20px 24px">
              <el-skeleton-item variant="text" style="width:92px;height:40px" />
              <div style="flex:1">
                <el-skeleton-item variant="text" style="width:60%;margin-bottom:10px" />
                <el-skeleton-item variant="text" style="width:35%" />
              </div>
            </div>
          </template>
        </el-skeleton>
      </div>
      <div v-for="n in 2" :key="n" class="panel skeleton-card">
        <el-skeleton animated>
          <template #template>
            <div class="sk-body">
              <el-skeleton-item variant="h3" style="width:36%;margin-bottom:12px" />
              <el-skeleton-item variant="text" style="width:85%" />
              <el-skeleton-item variant="text" style="width:70%" />
              <div style="display:flex;gap:8px;margin-top:14px">
                <el-skeleton-item variant="button" style="width:96px" />
                <el-skeleton-item variant="button" style="width:96px" />
                <el-skeleton-item variant="button" style="width:96px" />
              </div>
            </div>
          </template>
        </el-skeleton>
      </div>
      <p class="loading-caption">正在加载学习路线…</p>
    </div>

    <div v-else-if="loadError" class="panel load-error">
      <p>{{ loadError }}</p>
      <el-button type="primary" @click="load">重试</el-button>
    </div>

    <div v-else>
      <div class="panel path-summary">
        <div class="big-pct"><NumberFlow :value="pct" suffix="%" /></div>
        <div class="summary-main">
          <el-progress :percentage="pct" :stroke-width="8" :show-text="false" />
          <div class="summary-label">已完成 <NumberFlow :value="doneInPath" /> / <NumberFlow :value="totalLessons" /> 课{{ auth.user ? '' : ' · 登录后记录学习进度' }}</div>
          <div v-if="progressError" class="summary-error">{{ progressError }} <button class="checkin-retry" @click="load">重试</button></div>
        </div>
      </div>

      <CheckinCalendar class="path-checkin" />

      <div v-for="c in courses" :key="c.id" :id="'course-' + c.slug" class="course-block">
        <div class="course-block-head">
          <span class="level-badge" :class="'level-' + c.level">Lv.{{ c.level }}</span>
          <div class="course-titles">
            <h3>{{ c.title }}</h3>
            <p>{{ c.description }}</p>
          </div>
          <span class="course-pct-text">已完成 <b><NumberFlow :value="courseDone(c)" /> / <NumberFlow :value="courseLessons(c).length" /></b> 课</span>
        </div>
        <div class="timeline">
          <div
            v-for="(ch, ci) in c.chapters"
            :key="ch.id"
            class="timeline-item"
            :class="{ 'is-done': chapterDone(ch), 'is-current': chapterHasNext(ch) }"
          >
            <div class="timeline-node">{{ chapterNumber(c, ci) }}</div>
            <div class="panel chapter-card">
              <div class="chapter-head">
                <h4>{{ ch.title }}</h4>
                <span class="chapter-count">{{ chapterDoneCount(ch) }} / {{ ch.lessons.length }} 课已完成</span>
              </div>
              <div
                v-for="l in ch.lessons"
                :key="l.id"
                class="lesson-row"
                :class="lessonClass(l)"
                @click="$router.push('/lesson/' + l.slug)"
              >
                <span class="lesson-mark">{{ done.has(l.id) ? '✓' : lessonIndex(l) }}</span>
                <span class="lesson-title">{{ l.title }}</span>
                <span class="lesson-state">{{ lessonStateText(l) }}</span>
                <span class="lesson-chevron">›</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import NumberFlow from '@number-flow/vue';
import CheckinCalendar from '../components/CheckinCalendar.vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';
const auth = useAuthStore();
const route = useRoute();
const courses = ref<any[]>([]);
const loading = ref(true);
const loadError = ref('');
const progressError = ref('');
const done = ref<Set<string>>(new Set());
const totalLessons = computed(() =>
  courses.value.flatMap((c: any) => c.chapters.flatMap((ch: any) => ch.lessons)).length
);
// 分子分母同口径：只数路线里实际存在的课时，百分比 clamp 0-100。
const doneInPath = computed(() =>
  courses.value
    .flatMap((c: any) => c.chapters.flatMap((ch: any) => ch.lessons))
    .filter((l: any) => done.value.has(l.id)).length,
);
const pct = computed(() =>
  totalLessons.value
    ? Math.min(100, Math.max(0, Math.round((doneInPath.value / totalLessons.value) * 100)))
    : 0,
);
// 全路线的第一堂未完成课 = 下一课
const nextLessonId = computed(() => {
  for (const c of courses.value)
    for (const ch of c.chapters)
      for (const l of ch.lessons)
        if (!done.value.has(l.id)) return l.id;
  return null;
});
function courseLessons(c: any): any[] {
  return c.chapters.flatMap((ch: any) => ch.lessons);
}
function courseDone(c: any) {
  return courseLessons(c).filter((l: any) => done.value.has(l.id)).length;
}
function chapterNumber(c: any, ci: number) {
  let n = 0;
  for (const cc of courses.value) {
    if (cc.id === c.id) return n + ci + 1;
    n += cc.chapters.length;
  }
  return ci + 1;
}
function chapterDoneCount(ch: any) {
  return ch.lessons.filter((l: any) => done.value.has(l.id)).length;
}
function chapterDone(ch: any) {
  return ch.lessons.length > 0 && chapterDoneCount(ch) === ch.lessons.length;
}
function chapterHasNext(ch: any) {
  return ch.lessons.some((l: any) => l.id === nextLessonId.value);
}
function lessonIndex(l: any) {
  let n = 0;
  for (const c of courses.value)
    for (const ch of c.chapters)
      for (const x of ch.lessons) {
        n += 1;
        if (x.id === l.id) return n;
      }
  return n;
}
function lessonClass(l: any) {
  if (done.value.has(l.id)) return 'is-done';
  if (l.id === nextLessonId.value) return 'is-next';
  return 'is-todo';
}
function lessonStateText(l: any) {
  if (done.value.has(l.id)) return '已完成';
  if (l.id === nextLessonId.value) return '下一课';
  return '未开始';
}
async function scrollToCourse() {
  const slug = route.query.course;
  if (typeof slug !== 'string' || !slug) return;
  await nextTick();
  document.getElementById('course-' + slug)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function load() {
  loading.value = true;
  loadError.value = '';
  progressError.value = '';
  try {
    // 动态拉全部课程，不写死 lv0/lv1。
    const list = (await api.get('/courses')).data;
    const settled = await Promise.allSettled(
      (Array.isArray(list) ? list : []).map((c: any) => api.get('/courses/' + c.slug)),
    );
    const details = settled
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map((r) => r.value.data);
    if (Array.isArray(list) && list.length && !details.length) throw new Error('课程明细加载失败');
    courses.value = details;
  } catch (e: any) {
    loadError.value = e?.response?.data?.message || '学习路线加载失败，请检查网络后重试。';
    loading.value = false;
    return;
  }
  try {
    await auth.restore();
    if (auth.user) {
      const p = (await api.get('/progress')).data;
      done.value = new Set(p.filter((x: any) => x.completed).map((x: any) => x.lesson_id));
    }
  } catch {
    progressError.value = '学习进度加载失败，显示的可能不是最新进度。';
  } finally {
    loading.value = false;
  }
  scrollToCourse();
}
watch(() => route.query.course, () => { if (!loading.value) scrollToCourse(); });
onMounted(load);
</script>
