<template>
  <div class="panel checkin-card">
    <div class="panel-head">
      <CalendarCheckIcon :size="16" class="head-icon" />学习打卡
      <span v-if="auth.user" class="checkin-streak">
        <FlameIcon :size="16" class="flame-icon" />
        连续 <NumberFlow :value="streak" class="streak-num" /> 天
      </span>
    </div>
    <div class="panel-body">
      <template v-if="!auth.user">
        <p class="checkin-muted">登录后可以每日打卡，记录连续学习天数；完成课时也会自动打卡。</p>
        <el-button type="primary" @click="$router.push('/login')">登录 / 注册</el-button>
      </template>
      <template v-else>
        <div class="checkin-layout">
          <div class="calendar">
            <div class="calendar-bar">
              <button class="calendar-nav" aria-label="上个月" @click="shiftMonth(-1)"><ChevronLeftIcon :size="16" /></button>
              <span class="calendar-title">{{ viewYear }} 年 {{ viewMonth + 1 }} 月</span>
              <button class="calendar-nav" aria-label="下个月" @click="shiftMonth(1)"><ChevronRightIcon :size="16" /></button>
            </div>
            <div class="calendar-grid calendar-weekdays">
              <span v-for="d in ['一', '二', '三', '四', '五', '六', '日']" :key="d">{{ d }}</span>
            </div>
            <div class="calendar-grid">
              <span v-for="n in leadingBlanks" :key="'b' + n" class="calendar-day is-blank"></span>
              <span
                v-for="day in daysInMonth"
                :key="day"
                class="calendar-day"
                :class="{ 'is-checked': checked.has(dateStr(day)), 'is-today': dateStr(day) === today }"
                :title="dateStr(day)"
              >
                <CheckIcon v-if="checked.has(dateStr(day))" :size="13" class="calendar-check" />
                <span v-else>{{ day }}</span>
              </span>
            </div>
          </div>
          <div class="checkin-side">
            <p class="checkin-side-text">
              {{ todayChecked ? '今天已经打卡，继续保持。' : '今天还没打卡，点一下记录今天的学习。' }}
            </p>
            <el-button type="primary" :disabled="todayChecked || checking" @click="checkin">
              <CalendarCheckIcon ref="checkinIcon" :size="16" class="btn-icon" :is-animated="false" />
              {{ todayChecked ? '今日已打卡' : '今日打卡' }}
            </el-button>
            <p class="checkin-muted">完成任意一课也会自动打卡。</p>
            <p v-if="loadError" class="checkin-error">{{ loadError }} <button class="checkin-retry" @click="load">重试</button></p>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import NumberFlow from '@number-flow/vue';
import { toast } from 'vue-sonner';
import { CalendarCheckIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, FlameIcon } from '@animateicons/vue/lucide';
import api from '../api';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
function pad(n: number) { return String(n).padStart(2, '0'); }
function todayStr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
// today 是 ref 而不是挂载时算死的常量：页面开着跨零点也要刷新。
const today = ref(todayStr());
const viewYear = ref(new Date().getFullYear());
const viewMonth = ref(new Date().getMonth()); // 0-based
const checked = ref<Set<string>>(new Set());
const streak = ref(0);
const todayChecked = ref(false);
const checking = ref(false);
const loadError = ref('');
const checkinIcon = ref<any>(null);
let loadSeq = 0;
let dayTimer: ReturnType<typeof setInterval> | undefined;

const daysInMonth = computed(() => new Date(viewYear.value, viewMonth.value + 1, 0).getDate());
// Monday-first leading blanks
const leadingBlanks = computed(() => (new Date(viewYear.value, viewMonth.value, 1).getDay() + 6) % 7);
function dateStr(day: number) { return `${viewYear.value}-${pad(viewMonth.value + 1)}-${pad(day)}`; }

async function load() {
  if (!auth.user) return;
  const seq = ++loadSeq;
  try {
    const month = `${viewYear.value}-${pad(viewMonth.value + 1)}`;
    const { data } = await api.get('/progress/checkins', { params: { month, today: today.value } });
    if (seq !== loadSeq) return; // 切月/切账号后过期的响应丢弃
    checked.value = new Set(data.dates || []);
    streak.value = data.streak || 0;
    todayChecked.value = !!data.todayChecked;
    loadError.value = '';
  } catch {
    if (seq !== loadSeq) return;
    // 加载失败只提示，不清零已有数据（避免闪成「没打过卡」）。
    loadError.value = '打卡记录加载失败，显示的可能是旧数据。';
  }
}
function shiftMonth(delta: number) {
  const d = new Date(viewYear.value, viewMonth.value + delta, 1);
  viewYear.value = d.getFullYear();
  viewMonth.value = d.getMonth();
  load();
}
/** 跨零点检测：定时 + 页面重新可见时重算 today，变了就刷新。 */
function refreshToday() {
  const t = todayStr();
  if (t === today.value) return;
  const wasViewingCurrentMonth =
    `${viewYear.value}-${pad(viewMonth.value + 1)}` === today.value.slice(0, 7);
  today.value = t;
  todayChecked.value = false;
  if (wasViewingCurrentMonth) {
    const d = new Date();
    viewYear.value = d.getFullYear();
    viewMonth.value = d.getMonth();
  }
  load();
}
function onVisibility() {
  if (document.visibilityState === 'visible') refreshToday();
}
async function checkin() {
  if (checking.value) return;
  refreshToday();
  checking.value = true;
  checkinIcon.value?.startAnimation?.();
  try {
    const { data } = await api.post('/progress/checkin', { date: today.value });
    streak.value = data.streak ?? streak.value;
    todayChecked.value = true;
    const d = new Date();
    if (viewYear.value === d.getFullYear() && viewMonth.value === d.getMonth()) {
      checked.value = new Set(checked.value).add(today.value);
    }
    toast.success(`打卡成功，已连续学习 ${streak.value} 天`);
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '打卡失败，请稍后重试');
    load();
  } finally {
    checking.value = false;
  }
}
// 切账号（user id 变化）先重置再加载，不闪上一个账号的数据。
watch(
  () => auth.user?.id,
  (id, prevId) => {
    if (id === prevId) return;
    loadSeq += 1;
    checked.value = new Set();
    streak.value = 0;
    todayChecked.value = false;
    loadError.value = '';
    const d = new Date();
    viewYear.value = d.getFullYear();
    viewMonth.value = d.getMonth();
    today.value = todayStr(d);
    if (id) load();
  },
);
onMounted(() => {
  refreshToday();
  load();
  dayTimer = setInterval(refreshToday, 60_000);
  document.addEventListener('visibilitychange', onVisibility);
});
onBeforeUnmount(() => {
  if (dayTimer) clearInterval(dayTimer);
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>
