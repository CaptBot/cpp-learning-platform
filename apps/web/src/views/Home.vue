<template>
  <div class="page">
    <div class="hero">
      <div class="hero-copy">
        <span class="eyebrow">面向大学生的 C++ 课程平台</span>
        <h1 class="hero-title">打开浏览器，<br />就能<span class="accent-word">写出你的第一个 C++ 程序</span></h1>
        <p class="hero-sub">配合《程序设计基础》与实验课：系统路线 · 交互训练 · 在线判题 · AI 提示（待启用）。零安装，注册后学习进度自动保存。</p>
        <div class="hero-actions">
          <el-button type="primary" @click="goPath">开始学习路线</el-button>
          <el-button v-if="auth.ready && !auth.user" @click="$router.push('/login')">登录 / 注册</el-button>
        </div>
      </div>
      <div class="hero-code" aria-hidden="true">
        <div class="hero-code-bar">
          <span class="hero-code-dots"><i></i><i></i><i></i></span>
          <span class="hero-code-file">main.cpp</span>
          <span class="hero-code-lang">C++17</span>
        </div>
        <pre class="hero-code-body"><span class="tok-pre">#include &lt;iostream&gt;</span>
<span class="tok-kw">int</span> <span class="tok-fn">main</span>() {
    std::cout &lt;&lt; <span class="tok-str">"Hello, World!"</span>;
    <span class="tok-kw">return</span> 0;
}</pre>
        <div class="hero-code-out"><b>✓ 运行成功</b><span class="out-text">Hello, World!</span></div>
      </div>
    </div>

    <div class="stats-row">
      <div v-for="s in stats" :key="s.label" class="stat-card">
        <div class="stat-value">
          <span v-if="loading || loadError" class="stat-dash">—</span>
          <template v-else><NumberFlow :value="s.value" /><span v-if="s.unit">{{ s.unit }}</span></template>
        </div>
        <div class="stat-label">{{ s.label }}</div>
      </div>
    </div>

    <div class="section-head">
      <h2>学习路线</h2>
      <p>六个阶段，从零基础到综合实战</p>
    </div>
    <div v-if="loadError" class="panel load-error">
      <p>{{ loadError }}</p>
      <el-button type="primary" @click="load">重试</el-button>
    </div>
    <div v-else-if="loading" class="course-grid" aria-hidden="true">
      <div v-for="n in 2" :key="n" class="panel skeleton-card">
        <el-skeleton animated>
          <template #template>
            <div style="padding:20px 22px">
              <el-skeleton-item variant="h3" style="width:45%;margin-bottom:12px" />
              <el-skeleton-item variant="text" style="width:85%" />
              <el-skeleton-item variant="text" style="width:60%" />
            </div>
          </template>
        </el-skeleton>
      </div>
    </div>
    <div v-else class="course-grid">
      <el-card v-for="c in courses" :key="c.id" class="card-hover course-card" @click="goCourse(c)">
        <div class="course-top">
          <span class="level-badge" :class="'level-' + c.level">Lv.{{ c.level }}</span>
        </div>
        <h3>{{ c.title }}</h3>
        <p class="course-desc">{{ c.description }}</p>
        <div class="course-meta">
          <span><b><NumberFlow :value="chapterCount(c)" /></b> 章节</span>
          <span><b><NumberFlow :value="lessonCount(c)" /></b> 课时</span>
          <span><b><NumberFlow :value="problemCount(c)" /></b> 道练习题</span>
        </div>
        <div class="course-foot" v-if="auth.user">
          <el-progress :percentage="coursePct(c)" :stroke-width="6" />
          <span class="course-pct-text">已完成 <b>{{ doneCount(c) }} / {{ lessonCount(c) }}</b> 课</span>
        </div>
        <div class="course-foot" v-else>
          <span class="course-hint">{{ auth.ready ? '登录后记录学习进度' : '正在确认登录状态…' }}</span>
        </div>
      </el-card>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import NumberFlow from '@number-flow/vue';
import { toast } from 'vue-sonner';
import api from '../api';
import { useAuthStore } from '../stores/auth';
const auth = useAuthStore();
const router = useRouter();
function goPath() {
  router.push(auth.user ? '/path' : { path: '/login', query: { redirect: '/path' } });
}
function goCourse(c: any) {
  const target = `/path?course=${encodeURIComponent(c.slug)}`;
  router.push(auth.user ? target : { path: '/login', query: { redirect: target } });
}
const courses = ref<any[]>([]);
const details = ref<Record<string, any>>({});
const problems = ref<any[]>([]);
const done = ref<Set<string>>(new Set());
const loading = ref(true);
const loadError = ref('');
async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    courses.value = (await api.get('/courses')).data;
  } catch (e: any) {
    loadError.value = e?.response?.data?.message || '课程数据加载失败，请检查网络后重试。';
    loading.value = false;
    return;
  }
  loading.value = false;
  await auth.restore();
  if (auth.user) {
    // 明细/题目/进度任一失败不拖垮整页：计数回退到课程列表自带字段。
    try {
      const settled = await Promise.allSettled(
        courses.value.map((c: any) => api.get('/courses/' + c.slug)),
      );
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled') details.value[courses.value[i].slug] = r.value.data;
      });
      problems.value = (await api.get('/problems')).data;
      const p = (await api.get('/progress')).data;
      done.value = new Set(p.filter((x: any) => x.completed).map((x: any) => x.lesson_id));
    } catch {
      toast.error('学习进度加载失败，显示的可能不是最新进度');
    }
  }
}
onMounted(load);
const stats = computed(() => [
  { value: courses.value.length, unit: '', label: '学习阶段' },
  { value: courses.value.reduce((n: number, c: any) => n + (c.chapter_count || 0), 0), unit: '', label: '章节' },
  { value: courses.value.reduce((n: number, c: any) => n + (c.lesson_count || 0), 0), unit: '', label: '课时' },
  // 题目总数用后端 total_problem_count（全部题目，含未挂课时的），每行相同，取最大值而非求和。
  {
    value: courses.value.some((c: any) => c.total_problem_count != null)
      ? Math.max(...courses.value.map((c: any) => c.total_problem_count || 0))
      : courses.value.reduce((n: number, c: any) => n + (c.problem_count || 0), 0),
    unit: '', label: '练习题',
  },
]);
function lessonIds(c: any): string[] {
  return (details.value[c.slug]?.chapters || []).flatMap((ch: any) => ch.lessons.map((l: any) => l.id));
}
function chapterCount(c: any) { return c.chapter_count ?? details.value[c.slug]?.chapters?.length ?? 0; }
function lessonCount(c: any) { return c.lesson_count ?? lessonIds(c).length; }
function problemCount(c: any) {
  if (c.problem_count != null) return c.problem_count;
  const ids = new Set(lessonIds(c));
  return problems.value.filter((p: any) => ids.has(p.lesson_id)).length;
}
function doneCount(c: any) { return lessonIds(c).filter((id: string) => done.value.has(id)).length; }
function coursePct(c: any) {
  const t = lessonCount(c);
  if (!t) return 0;
  return Math.min(100, Math.max(0, Math.round((doneCount(c) / t) * 100)));
}
</script>
