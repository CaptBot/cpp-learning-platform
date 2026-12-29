<template>
  <el-row :gutter="16" v-if="lesson" class="lesson-page">
    <el-col :span="6" class="lesson-col-left">
      <div class="panel lesson-panel doc-panel">
        <div class="panel-head"><BookOpenIcon :size="16" class="head-icon" />课程讲解</div>
        <div class="panel-body">
          <MarkdownView :source="lesson.body_md" />
          <div class="lesson-divider">
            <el-button class="complete-btn" size="default" disabled>
              <CircleCheckIcon :size="16" class="btn-icon" :is-animated="false" />
              {{ !progressLoaded ? (progressFailed ? '进度加载失败，请刷新重试' : '进度加载中…') : doneIds.has(lesson.id) ? '本课已完成' : '提交练习判题通过后自动完成（+10 XP）' }}
            </el-button>
          </div>
        </div>
      </div>
    </el-col>
    <el-col :span="12" class="lesson-col-mid">
      <div class="panel problem-panel">
        <div class="panel-head"><CodeXmlIcon :size="16" class="head-icon" />练习题</div>
        <div class="panel-body">
          <el-select :model-value="problemSlug" placeholder="选择练习题" @change="onProblemChange">
            <el-option v-for="p in displayedProblems" :key="p.slug" :label="`${p.title}（${typeLabel(p.type)}）`" :value="p.slug" />
          </el-select>
          <p v-if="problemsError" class="problem-error">{{ problemsError }} <button class="checkin-retry" @click="loadProblems">重试</button></p>
          <p v-else-if="lessonProblems.length && displayedProblems === lessonProblems" class="problem-scope">已优先显示本课练习题</p>
          <MarkdownView v-if="problem" :source="problem.statement_md" />
        </div>
      </div>
      <div class="panel editor-panel" :class="{ 'is-dragover': editorDragOver }" @dragover.prevent="editorDragOver = true" @dragleave="editorDragOver = false" @drop.prevent="onEditorDrop">
        <div class="editor-bar">
          <div class="editor-file"><span class="file-dot"></span>main.cpp <span class="lang-badge">C++17</span></div>
          <div class="editor-actions">
            <el-button :disabled="busy" @click="submit('run')"><PlayIcon ref="runIcon" :size="15" class="btn-icon" :is-animated="false" />{{ busy && busyMode === 'run' ? '运行中…' : '运行代码' }}</el-button>
            <el-button type="primary" :disabled="busy" @click="submit('judge')">
              <CircleCheckIcon v-if="lastVerdict === 'AC'" :size="15" class="btn-icon" />
              <SendIcon v-else ref="submitIcon" :size="15" class="btn-icon" :is-animated="false" />
              {{ busy && busyMode === 'judge' ? '判题中…' : '提交判题' }}
            </el-button>
            <el-button link @click="copyCode"><CopyIcon :size="14" class="btn-icon" />复制</el-button>
            <el-button link @click="resetCode"><RotateCcwIcon ref="resetIcon" :size="14" class="btn-icon" :is-animated="false" />重置代码</el-button>
          </div>
        </div>
        <div class="editor-body"><MonacoEditor v-model="code" fill /></div>
        <div v-if="editorDragOver" class="editor-drop-hint">松开鼠标，把 .cpp 文件载入编辑器</div>
      </div>
      <div class="panel console-panel" :class="'is-' + resultStatus">
        <div class="console-head">控制台 / 测试结果<span class="status-pill">{{ resultLabel }}</span></div>
        <pre class="console-body" :class="{ 'console-placeholder': !resultText }">{{ resultText || '点击「运行代码」或「提交判题」后，结果会显示在这里。' }}</pre>
      </div>
    </el-col>
    <el-col :span="6" class="lesson-col-right">
      <div class="panel ai-panel">
        <div class="panel-head"><SparklesIcon :size="16" class="head-icon" />AI 私人教师</div>
        <div class="panel-body ai-chat">
          <p v-if="aiEnabled === false" class="ai-note">AI 私人教师尚未启用：管理员还没有配置模型服务。配置后刷新页面即可向它提问、要提示、分析报错。</p>
          <div ref="aiMessagesEl" class="ai-messages">
            <p v-if="!aiMessages.length" class="ai-empty">卡住了？可以问我概念、要思路提示，或让我分析报错和点评代码。我会结合本课和当前题目回答，先引导你自己想出来。</p>
            <div v-for="(m, i) in aiMessages" :key="i" class="ai-msg" :class="'is-' + m.role">
              <MarkdownView v-if="m.role === 'assistant'" :source="m.content" />
              <p v-else class="ai-msg-text">{{ m.content }}</p>
              <button v-if="m.error" class="ai-retry" :disabled="aiLoading" @click="retryAi(i)">重试</button>
            </div>
            <div v-if="aiLoading" class="ai-msg is-assistant ai-thinking">老师思考中…</div>
          </div>
          <div class="ai-quick">
            <el-button size="small" :disabled="aiLoading || aiEnabled === false" @click="quickAi('hint')">给点提示</el-button>
            <el-button size="small" :disabled="aiLoading || aiEnabled === false" @click="quickAi('explain_error')">分析报错</el-button>
            <el-button size="small" :disabled="aiLoading || aiEnabled === false" @click="quickAi('review')">点评代码</el-button>
          </div>
          <div class="ai-input-row">
            <el-input
              v-model="aiInput"
              type="textarea"
              :rows="2"
              maxlength="1000"
              resize="none"
              :disabled="aiLoading || aiEnabled === false"
              placeholder="向 AI 老师提问…（Enter 发送，Shift+Enter 换行）"
              @keydown.enter.exact.prevent="sendAiInput"
            />
            <el-button type="primary" :disabled="aiLoading || aiEnabled === false || !aiInput.trim()" @click="sendAiInput">
              {{ aiLoading ? '思考中…' : '发送' }}
            </el-button>
          </div>
        </div>
      </div>
      <div class="panel rail-panel" v-if="chapterInfo">
        <div class="panel-head"><ListChecksIcon :size="16" class="head-icon" />本章课时</div>
        <div class="panel-body">
          <div class="rail-chapter">{{ chapterInfo.course.title }} · 第 {{ chapterInfo.index + 1 }} 章 {{ chapterInfo.chapter.title }}</div>
          <ul class="rail-lessons">
            <li v-for="(l, i) in chapterInfo.chapter.lessons" :key="l.id" :class="{ 'is-current': l.id === lesson.id, 'is-done': doneIds.has(l.id) }">
              <router-link v-if="l.id !== lesson.id" :to="'/lesson/' + l.slug"><span class="rail-num">{{ i + 1 }}</span><span class="rail-title">{{ l.title }}</span><span v-if="doneIds.has(l.id)" class="rail-check">✓</span></router-link>
              <span v-else class="rail-current"><span class="rail-num">{{ i + 1 }}</span><span class="rail-title">{{ l.title }}</span><em class="rail-tag">当前</em></span>
            </li>
          </ul>
        </div>
      </div>
      <div class="panel rail-panel">
        <div class="panel-head"><TrophyIcon :size="16" class="head-icon" />学习进度</div>
        <div class="panel-body">
          <template v-if="auth.user">
            <div class="rail-progress-top"><span class="rail-lv">Lv.{{ displayLevel }}</span><span><NumberFlow :value="auth.user.xp" /> XP</span><span class="rail-count">已完成 <NumberFlow :value="doneCount" /> / <NumberFlow :value="totalLessons" /> 课</span></div>
            <el-progress :percentage="pct" :stroke-width="8" :show-text="false" />
          </template>
          <p v-else class="rail-muted">登录后记录学习进度。</p>
        </div>
      </div>
      <div class="panel rail-panel">
        <div class="panel-head">C++ 速查 · {{ cheat.topic }}</div>
        <div class="panel-body">
          <dl class="cheat-list">
            <div v-for="item in cheat.items" :key="item.code"><dt><code>{{ item.code }}</code></dt><dd>{{ item.desc }}</dd></div>
          </dl>
        </div>
      </div>
    </el-col>
  </el-row>
  <div v-else-if="loadError" class="lesson-loading">
    <div class="panel load-error">
      <p>{{ loadError }}</p>
      <div class="load-error-actions">
        <el-button type="primary" @click="init(route.params.slug as string)">重试</el-button>
        <el-button @click="$router.push('/path')">回到学习路线</el-button>
      </div>
    </div>
  </div>
  <div v-else class="lesson-loading">
    <div class="panel skeleton-card">
      <el-skeleton animated>
        <template #template>
          <div style="padding:16px 20px">
            <el-skeleton-item variant="h3" style="width:40%;margin-bottom:12px" />
            <el-skeleton-item variant="text" style="width:90%" />
            <el-skeleton-item variant="text" style="width:75%" />
          </div>
        </template>
      </el-skeleton>
    </div>
    <p class="loading-caption">正在加载课时…</p>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import api from '../api';
import { useAuthStore } from '../stores/auth';
import NumberFlow from '@number-flow/vue';
import { toast } from 'vue-sonner';
import { BookOpenIcon, CircleCheckIcon, CodeXmlIcon, CopyIcon, ListChecksIcon, PlayIcon, RotateCcwIcon, SendIcon, SparklesIcon, TrophyIcon } from '@animateicons/vue/lucide';
import MonacoEditor from '../components/MonacoEditor.vue';
import MarkdownView from '../components/MarkdownView.vue';
import { getCheatsheet } from '../data/cheatsheet';
const route = useRoute(); const auth = useAuthStore();
// 新等级曲线：Lv.1 起步、100 XP/级、封顶 100（70 XP = Lv.1）。
const displayLevel = computed(() =>
  auth.user?.levelInfo?.level ?? Math.min(100, Math.floor((auth.user?.xp || 0) / 100) + 1));
const lesson = ref<any>(null); const problems = ref<any[]>([]); const problem = ref<any>(null);
const problemSlug = ref(''); const code = ref(''); const resultText = ref('');
const courses = ref<any[]>([]);
const lastVerdict = ref('');
const editorDragOver = ref(false);
const runIcon = ref<any>(null); const submitIcon = ref<any>(null);
const resetIcon = ref<any>(null);
const doneIds = ref<Set<any>>(new Set());
const loadError = ref('');
const problemsError = ref('');
const progressLoaded = ref(false);
const progressFailed = ref(false);
const busy = ref(false);
const busyMode = ref('');
// AI 私人教师对话：历史只保留在当前课时会话内，切课清空。
const aiMessages = ref<{ role: 'user' | 'assistant'; content: string; error?: boolean; payload?: any }[]>([]);
const aiInput = ref('');
const aiLoading = ref(false);
const aiEnabled = ref<boolean | null>(null); // null=状态未知，先允许尝试
const aiMessagesEl = ref<HTMLElement | null>(null);
let aiSeq = 0;
const baselineCode = ref(''); // 当前起始代码，判断编辑器是否改动过
let lessonSeq = 0;
let problemSeq = 0;
let submitSeq = 0;

// 右栏速查随课时主题变化（slug 精确匹配，关键词兜底）。
const cheat = computed(() => getCheatsheet(lesson.value?.slug, lesson.value?.title));
const chapterInfo = computed(() => {
  if (!lesson.value) return null;
  for (const c of courses.value) {
    const idx = (c.chapters || []).findIndex((ch: any) => ch.id === lesson.value.chapter_id);
    if (idx >= 0) return { course: c, chapter: c.chapters[idx], index: idx };
  }
  return null;
});
const allLessonIds = computed(() =>
  courses.value.flatMap((c: any) => (c.chapters || []).flatMap((ch: any) => (ch.lessons || []).map((l: any) => l.id))),
);
const totalLessons = computed(() => allLessonIds.value.length);
// 分子分母同口径：只数课程里实际存在的课时。
const doneCount = computed(() => allLessonIds.value.filter((id: any) => doneIds.value.has(id)).length);
const pct = computed(() =>
  totalLessons.value ? Math.min(100, Math.max(0, Math.round((doneCount.value / totalLessons.value) * 100))) : 0,
);
// 下拉优先本课题目，本课没有题时才显示全部。
const lessonProblems = computed(() =>
  lesson.value ? problems.value.filter((p: any) => p.lesson_id === lesson.value.id) : [],
);
const displayedProblems = computed(() => (lessonProblems.value.length ? lessonProblems.value : problems.value));
function typeLabel(t: string) {
  return ({ fill: '填空', fix: '纠错', code: '独立编程' } as any)[t] || t;
}

async function loadProgress() {
  await auth.restore();
  if (!auth.user) { doneIds.value = new Set(); progressLoaded.value = true; return; }
  try {
    const p = (await api.get('/progress')).data;
    doneIds.value = new Set(p.filter((x: any) => x.completed).map((x: any) => x.lesson_id));
    progressLoaded.value = true;
    progressFailed.value = false;
  } catch {
    // 进度没拿到前状态提示不下结论，避免误判未完成。
    progressLoaded.value = false;
    progressFailed.value = true;
  }
}
function clearConsole() {
  resultText.value = '';
  resultState.value = 'idle';
  lastVerdict.value = '';
}
async function loadLesson(slug: string) {
  const seq = ++lessonSeq;
  submitSeq += 1; // 切换课时取消旧轮询
  busy.value = false;
  loadError.value = '';
  lesson.value = null;
  problemSlug.value = ''; problem.value = null;
  clearConsole();
  aiSeq += 1; aiLoading.value = false; aiMessages.value = []; aiInput.value = '';
  try {
    const data = (await api.get('/lessons/' + slug)).data;
    if (seq !== lessonSeq) return;
    lesson.value = data;
    code.value = data.starter_code || '';
    baselineCode.value = code.value;
  } catch (e: any) {
    if (seq !== lessonSeq) return;
    loadError.value = e?.response?.status === 404
      ? '这节课不存在，可能链接写错了或内容已被移动。'
      : e?.response?.data?.message || '课时加载失败，请检查网络后重试。';
  }
}
async function loadProblems() {
  problemsError.value = '';
  try {
    problems.value = (await api.get('/problems')).data;
  } catch (e: any) {
    problemsError.value = e?.response?.data?.message || '练习题列表加载失败。';
  }
}
async function loadCourses() {
  try {
    // 动态拉全部课程，不写死 lv0/lv1。
    const list = (await api.get('/courses')).data;
    const settled = await Promise.allSettled(
      (Array.isArray(list) ? list : []).map((c: any) => api.get('/courses/' + c.slug)),
    );
    courses.value = settled
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map((r) => r.value.data);
  } catch { courses.value = []; }
}
async function applyQueryProblem() {
  const slug = route.query.problem;
  if (typeof slug !== 'string' || !slug || slug === problemSlug.value) return;
  if (!problems.value.some((p: any) => p.slug === slug)) return;
  await selectProblem(slug, false);
}
async function init(slug: string) {
  await loadLesson(slug);
  if (!lesson.value) return;
  await Promise.all([loadProblems(), loadCourses(), loadProgress()]);
  await applyQueryProblem();
}

// done = run 成功（中性色，不冒充判题通过）；pass 只给 judge AC。
const resultState = ref<'idle' | 'running' | 'done' | 'pass' | 'fail'>('idle');
const resultMode = ref('');
const resultStatus = computed(() => resultState.value);
const resultLabel = computed(() => {
  switch (resultState.value) {
    case 'running': return resultMode.value === 'run' ? '运行中…' : '判题中…';
    case 'done': return '运行完成';
    case 'pass': return '全部测试通过';
    case 'fail': return resultMode.value === 'run' ? '运行失败' : '未通过';
    default: return '等待运行';
  }
});
const VERDICT_TEXT: Record<string, string> = {
  AC: '✅ 全部测试通过（AC）',
  WA: '❌ 答案错误（WA）：输出和期望不一致',
  CE: '❌ 编译错误（CE）：代码没通过编译',
  RE: '❌ 运行错误（RE）：程序崩溃或非零退出',
  TLE: '❌ 超时（TLE）：程序运行超过时间限制，已被终止',
};
function formatResult(mode: string, s: any): string {
  const lines: string[] = [];
  const results = Array.isArray(s.results) ? s.results : [];
  if (mode === 'run') {
    const r = results[0];
    if (s.verdict === 'CE') {
      resultState.value = 'fail';
      lines.push('❌ 编译错误（CE）', '', r?.stderr?.slice(0, 1000) || '（无编译输出）');
    } else if (s.verdict === 'TLE') {
      resultState.value = 'fail';
      lines.push('❌ 运行超时（TLE）：程序运行超过时间限制，已被终止');
      if (r?.stdout) lines.push('', '超时前的输出：', r.stdout);
    } else if (s.verdict === 'RE' || (r && r.exit_code != null && r.exit_code !== 0)) {
      resultState.value = 'fail';
      lines.push('❌ 运行错误（RE）：程序崩溃或非零退出' + (r?.exit_code != null ? `（退出码 ${r.exit_code}）` : ''));
      lines.push('', '输出：', r?.stdout || '（无输出）');
      if (r?.stderr) lines.push('', '错误信息：', r.stderr.slice(0, 1000));
    } else {
      // verdict OK：只是跑完了，不等于判题通过，不用绿色「通过」。
      resultState.value = 'done';
      lines.push('运行完成', '', '输出：', r?.stdout || '（无输出）');
      if (r?.stderr) lines.push('', '错误信息：', r.stderr.slice(0, 1000));
    }
    return lines.join('\n');
  }
  resultState.value = s.verdict === 'AC' ? 'pass' : 'fail';
  lines.push(VERDICT_TEXT[s.verdict] || `判题结果：${s.verdict || '未知'}`);
  results.forEach((r: any, i: number) => {
    lines.push('', `测试 ${i + 1}：${r.passed ? '✅ 通过' : '❌ 未通过'}（${r.time_ms ?? '—'} ms）`, `你的输出：${JSON.stringify(r.stdout ?? '')}`);
    if (r.stderr) lines.push(`错误信息：${r.stderr.slice(0, 500)}`);
  });
  return lines.join('\n');
}
async function selectProblem(slug: string, confirmDirty: boolean) {
  if (confirmDirty && code.value !== baselineCode.value) {
    try {
      await ElMessageBox.confirm('编辑器里的代码已经改动过，切换题目会载入新题的起始代码，当前改动将丢失。确定切换吗？', '切换题目', {
        confirmButtonText: '确定切换', cancelButtonText: '取消', type: 'warning',
      });
    } catch { return; }
  }
  const seq = ++problemSeq;
  submitSeq += 1; // 切换题目取消旧轮询
  busy.value = false;
  clearConsole(); // 选题后清旧控制台提示
  const prevSlug = problemSlug.value;
  const prevProblem = problem.value;
  problemSlug.value = slug;
  try {
    const data = (await api.get('/problems/' + slug)).data;
    if (seq !== problemSeq) return; // 快速切换时丢弃过期响应
    problem.value = data;
    code.value = data.starter_code || lesson.value?.starter_code || '';
    baselineCode.value = code.value;
  } catch (e: any) {
    if (seq !== problemSeq) return;
    problemSlug.value = prevSlug;
    problem.value = prevProblem;
    toast.error(e?.response?.status === 404 ? '这道练习题不存在' : e?.response?.data?.message || '练习题加载失败，请重试');
  }
}
function onProblemChange(slug: string) {
  if (slug && slug !== problemSlug.value) selectProblem(slug, true);
}
async function submit(mode: string) {
  if (busy.value) return; // 防重入
  if (!auth.user) { resultText.value = '请先登录。'; toast.error('请先登录再运行代码'); return; }
  if (mode === 'judge' && !problem.value) { resultText.value = '请先在上方选择一道练习题，再提交判题；只想试运行请点「运行代码」。'; toast.warning('请先选择一道练习题再提交判题'); return; }
  if (mode === 'run') runIcon.value?.startAnimation?.(); else submitIcon.value?.startAnimation?.();
  const seq = ++submitSeq;
  const xpBefore = auth.user?.xp ?? 0; // AC 后对比，判断本次是否首次完成发了 XP
  busy.value = true;
  busyMode.value = mode;
  resultMode.value = mode;
  resultText.value = mode === 'run' ? '运行中…' : '判题中…';
  resultState.value = 'running';
  try {
    const { data } = await api.post('/submissions', { problem_id: problem.value?.id, lesson_id: lesson.value.id, code: code.value, mode });
    if (seq !== submitSeq) return;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (seq !== submitSeq) return; // 已切换课时/题目或发起了新提交
      const s = (await api.get('/submissions/' + data.id)).data;
      if (seq !== submitSeq) return;
      if (s.status === 'error') {
        resultState.value = 'fail';
        resultText.value = `判题服务出错：${s.message || s.error || '请稍后重试，仍失败请联系管理员。'}`;
        toast.error('判题服务出错，请稍后重试');
        return;
      }
      if (s.status === 'done') {
        resultText.value = formatResult(mode, s);
        lastVerdict.value = s.verdict || '';
        if (mode === 'run') {
          if (resultState.value === 'done') toast.success('运行完成');
          else toast.error('运行失败，详情见控制台');
        } else if (s.verdict === 'AC') {
          // AC 已在后端同事务自动完成课时+发 XP，刷新进度与顶栏等级。
          await Promise.allSettled([loadProgress(), auth.refresh()]);
          if (seq !== submitSeq) return;
          if ((auth.user?.xp ?? 0) > xpBefore) toast.success('判题通过，本课完成 +10 XP');
          else toast.success('全部测试通过（AC）');
        } else toast.error(VERDICT_TEXT[s.verdict] || `判题结果：${s.verdict}`);
        return;
      }
    }
    if (seq !== submitSeq) return;
    resultState.value = 'fail';
    resultText.value = '等待结果超时，请稍后重新运行或提交。';
    toast.error('等待结果超时，请稍后重试');
  } catch (e: any) {
    if (seq !== submitSeq) return;
    resultState.value = 'fail';
    const status = e?.response?.status;
    resultText.value = status === 401
      ? '登录状态已失效，请重新登录再提交。'
      : `提交失败${status ? `（HTTP ${status}）` : ''}：${e?.response?.data?.message || e?.message || '网络错误'}。请重试，仍失败请把这行提示发给管理员。`;
    toast.error(status === 401 ? '登录状态已失效，请重新登录' : '提交失败，请重试');
  } finally {
    if (seq === submitSeq) { busy.value = false; busyMode.value = ''; }
  }
}
async function loadAiStatus() {
  try {
    const { data } = await api.get('/ai/status');
    aiEnabled.value = !!data.enabled;
  } catch { aiEnabled.value = null; }
}
function scrollAiToBottom() {
  nextTick(() => {
    const el = aiMessagesEl.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}
async function sendAi(mode: string, question: string) {
  if (aiLoading.value || aiEnabled.value === false) return;
  const payload = {
    question,
    mode,
    lesson_slug: lesson.value?.slug,
    problem_slug: problemSlug.value || undefined,
    code: code.value,
    console_output: resultText.value,
    // 只带最近几轮成功对话做上下文，失败消息不进历史。
    history: aiMessages.value.filter((m) => !m.error).slice(-6)
      .map((m) => ({ role: m.role, content: m.content })),
  };
  aiMessages.value.push({ role: 'user', content: question });
  scrollAiToBottom();
  await requestAi(payload);
}
async function requestAi(payload: any) {
  const seq = ++aiSeq;
  aiLoading.value = true;
  scrollAiToBottom();
  try {
    const { data } = await api.post('/ai/ask', payload);
    if (seq !== aiSeq) return; // 已切课，丢弃过期回复
    aiEnabled.value = !!data.enabled;
    aiMessages.value.push({ role: 'assistant', content: data.answer || 'AI 未返回内容。' });
  } catch (e: any) {
    if (seq !== aiSeq) return;
    const msg = e?.response?.data?.message || 'AI 老师暂时联系不上，请稍后重试。';
    aiMessages.value.push({ role: 'assistant', content: msg, error: true, payload });
    toast.error(msg);
  } finally {
    if (seq === aiSeq) { aiLoading.value = false; scrollAiToBottom(); }
  }
}
function retryAi(index: number) {
  const m = aiMessages.value[index];
  if (!m?.payload || aiLoading.value) return;
  aiMessages.value.splice(index, 1);
  requestAi(m.payload);
}
function sendAiInput() {
  const q = aiInput.value.trim();
  if (!q || aiLoading.value) return;
  aiInput.value = '';
  sendAi('ask', q);
}
function quickAi(mode: string) {
  if (aiLoading.value) return;
  if (mode === 'explain_error' && !resultText.value) {
    toast.warning('先点「运行代码」或「提交判题」，有结果后我再帮你分析');
    return;
  }
  if (mode === 'review' && !code.value.trim()) {
    toast.warning('编辑器里还没有代码，先写一点再点评');
    return;
  }
  const text = {
    hint: '请给我这道题的思路提示，先不要给完整答案。',
    explain_error: '我的代码运行/判题出错了，请结合控制台结果帮我分析原因。',
    review: '请点评一下我的代码。',
  }[mode] || '';
  sendAi(mode, text);
}
function resetCode() {
  resetIcon.value?.startAnimation?.();
  code.value = problem.value?.starter_code || lesson.value.starter_code || '';
  baselineCode.value = code.value;
  lastVerdict.value = '';
  toast.success('代码已重置');
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText(code.value);
    toast.success('代码已复制到剪贴板');
  } catch {
    toast.error('复制失败，请手动选择复制');
  }
}
async function onEditorDrop(e: DragEvent) {
  editorDragOver.value = false;
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  if (!/\.(cpp|cc|cxx|txt)$/i.test(file.name)) { toast.error('只支持拖入 .cpp / .cc / .cxx / .txt 文件'); return; }
  if (file.size > 100 * 1024) { toast.error('文件超过 100KB，已拒绝载入'); return; }
  try {
    code.value = await file.text();
    lastVerdict.value = '';
    toast.success(`已载入 ${file.name}`);
  } catch {
    toast.error('读取文件失败');
  }
}
onMounted(() => { loadAiStatus(); init(route.params.slug as string); });
watch(() => route.params.slug, (s) => { if (s) init(s as string); });
watch(() => route.query.problem, () => { applyQueryProblem(); });
onBeforeUnmount(() => { submitSeq += 1; lessonSeq += 1; problemSeq += 1; aiSeq += 1; });
</script>
