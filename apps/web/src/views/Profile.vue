<template>
  <div class="page profile-page">
    <div class="page-head">
      <span class="eyebrow">个人中心</span>
      <h1>我的等级与经验</h1>
      <p>每完成一课获得 10 XP，每 100 XP 升一级，100 级满级。</p>
    </div>

    <div v-if="loading" class="panel skeleton-card profile-skeleton">
      <el-skeleton animated>
        <template #template>
          <div class="sk-body">
            <div style="display:flex;gap:18px;align-items:center;margin-bottom:18px">
              <el-skeleton-item variant="circle" style="width:72px;height:72px" />
              <div style="flex:1">
                <el-skeleton-item variant="h3" style="width:32%;margin-bottom:10px" />
                <el-skeleton-item variant="text" style="width:48%" />
              </div>
              <el-skeleton-item variant="text" style="width:110px;height:44px" />
            </div>
            <el-skeleton-item variant="text" style="width:100%;height:14px;margin-bottom:12px" />
            <el-skeleton-item variant="text" style="width:55%" />
          </div>
        </template>
      </el-skeleton>
      <p class="loading-caption">正在加载个人中心…</p>
    </div>

    <div v-else-if="loadError" class="panel load-error">
      <p>{{ loadError }}</p>
      <el-button type="primary" @click="load">重试</el-button>
    </div>

    <template v-else-if="profile">
      <div class="panel profile-head-card">
        <div class="profile-avatar" aria-hidden="true">{{ avatarInitial }}</div>
        <div class="profile-identity">
          <h2>{{ profile.user.nickname || profile.user.email }}</h2>
          <p class="profile-meta">{{ profile.user.email }}</p>
          <p class="profile-meta">
            <span class="profile-role">{{ roleText }}</span>
            <span>注册于 {{ formatDate(profile.user.created_at) }}</span>
          </p>
        </div>
        <div class="profile-level">
          <div class="profile-level-big">Lv.<NumberFlow :value="info.level" /><span class="profile-level-max"> / 100</span></div>
          <div class="profile-level-sub">{{ info.level >= 100 ? '已满级' : `距 Lv.${info.level + 1} 还差 ${info.xpToNextLevel} XP` }}</div>
        </div>
        <div class="profile-xp-bar">
          <el-progress :percentage="info.progressPercent" :stroke-width="12" :show-text="false" />
          <div class="profile-xp-labels">
            <span v-if="info.level >= 100">已满级 · 总经验 <NumberFlow :value="info.xp" /> XP（继续累计）</span>
            <span v-else>本级 <NumberFlow :value="info.xpInLevel" /> / {{ info.xpForNextLevel }} XP</span>
            <span>总经验 <b><NumberFlow :value="info.xp" /> XP</b></span>
          </div>
        </div>
      </div>

      <div class="stats-row profile-stats">
        <div class="stat-card">
          <div class="stat-value"><NumberFlow :value="profile.stats.completedLessons" /><span>课</span></div>
          <div class="stat-label">已完成课时</div>
        </div>
        <div class="stat-card">
          <div class="stat-value"><NumberFlow :value="profile.stats.totalCheckins" /><span>天</span></div>
          <div class="stat-label">累计打卡</div>
        </div>
        <div class="stat-card">
          <div class="stat-value"><NumberFlow :value="profile.stats.currentStreak" /><span>天</span></div>
          <div class="stat-label">当前连续打卡</div>
        </div>
        <div class="stat-card">
          <div class="stat-value"><NumberFlow :value="info.xp" /><span>XP</span></div>
          <div class="stat-label">总经验</div>
        </div>
      </div>

      <div class="section-head">
        <h2>经验值记录</h2>
        <p v-if="eventsLoaded">共 {{ eventsTotal }} 条</p>
      </div>

      <div v-if="eventsLoading && !eventsLoaded" class="panel skeleton-card">
        <el-skeleton animated :rows="4" />
      </div>
      <div v-else-if="eventsError && !events.length" class="panel load-error">
        <p>{{ eventsError }}</p>
        <el-button type="primary" @click="loadEvents(true)">重试</el-button>
      </div>
      <div v-else class="panel xp-events-card">
        <p v-if="!events.length" class="xp-events-empty">还没有经验值记录，完成一课就能获得 10 XP。</p>
        <ul v-else class="xp-events-list">
          <li v-for="e in events" :key="e.id" class="xp-event-row">
            <div class="xp-event-main">
              <div class="xp-event-title">
                <span class="xp-event-source">{{ sourceText(e.source) }}</span>
                <span v-if="e.detail" class="xp-event-detail">{{ e.detail }}</span>
              </div>
              <div class="xp-event-time">{{ formatDateTime(e.created_at) }}</div>
            </div>
            <div class="xp-event-amount">+{{ e.amount }} XP</div>
            <div class="xp-event-balance">余额 {{ e.balance_after }} XP</div>
          </li>
        </ul>
        <div v-if="eventsError && events.length" class="xp-events-more-error">
          {{ eventsError }} <button class="checkin-retry" @click="loadEvents(false)">重试</button>
        </div>
        <div v-if="hasMore" class="xp-events-more">
          <el-button :loading="eventsLoading" @click="loadEvents(false)">加载更多</el-button>
        </div>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import NumberFlow from '@number-flow/vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const profile = ref<any>(null);
const loading = ref(true);
const loadError = ref('');
const events = ref<any[]>([]);
const eventsTotal = ref(0);
const eventsLoading = ref(false);
const eventsLoaded = ref(false);
const eventsError = ref('');
const PAGE_SIZE = 20;

const info = computed(() => profile.value?.levelInfo || { level: 1, xp: 0, xpInLevel: 0, xpForNextLevel: 100, xpToNextLevel: 100, progressPercent: 0 });
const avatarInitial = computed(() => {
  const name = (profile.value?.user?.nickname || profile.value?.user?.email || '?').trim();
  return name ? name[0].toUpperCase() : '?';
});
const roleText = computed(() => (profile.value?.user?.role === 'admin' ? '管理员' : '学生'));
const hasMore = computed(() => eventsLoaded.value && events.value.length < eventsTotal.value);

function sourceText(source: string) {
  if (source === 'lesson_complete') return '完成课时';
  if (source === 'legacy') return '历史经验';
  return source || '经验变动';
}
function formatDate(v: string) {
  const d = new Date(v);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('zh-CN');
}
function formatDateTime(v: string) {
  const d = new Date(v);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('zh-CN', { hour12: false });
}

async function loadEvents(reset: boolean) {
  if (eventsLoading.value) return;
  eventsLoading.value = true;
  eventsError.value = '';
  try {
    const offset = reset ? 0 : events.value.length;
    const { data } = await api.get('/profile/xp-events', { params: { limit: PAGE_SIZE, offset } });
    events.value = reset ? data.items : [...events.value, ...data.items];
    eventsTotal.value = data.total;
    eventsLoaded.value = true;
  } catch {
    eventsError.value = '经验值记录加载失败，请稍后重试。';
  } finally {
    eventsLoading.value = false;
  }
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    await auth.restore();
    const { data } = await api.get('/profile');
    profile.value = data;
    // 顶栏等级/XP 与个人中心保持一致。
    if (auth.user) auth.user = { ...auth.user, xp: data.levelInfo.xp, level: data.levelInfo.level, levelInfo: data.levelInfo };
    await loadEvents(true);
  } catch {
    loadError.value = '个人中心加载失败，请检查网络后重试。';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>
