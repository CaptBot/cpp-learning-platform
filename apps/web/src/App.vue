<template>
  <el-container>
    <el-header class="app-header">
      <router-link to="/" class="brand">
        <span class="logo-mark">&lt;/&gt;</span>
        <b class="wordmark">C++ 学习平台</b>
      </router-link>
      <nav v-if="auth.user" class="main-nav">
        <router-link to="/" class="nav-link">首页</router-link>
        <router-link to="/path" class="nav-link">学习路线</router-link>
        <router-link to="/profile" class="nav-link">个人中心</router-link>
        <router-link v-if="auth.user?.role === 'admin'" to="/admin" class="nav-link">管理后台</router-link>
      </nav>
      <span class="header-spacer"></span>
      <!-- auth 未确认前显示占位，不闪「未登录」按钮 -->
      <span v-if="!auth.ready" class="auth-placeholder" aria-hidden="true"></span>
      <template v-else-if="auth.user">
        <button class="search-button" @click="palette?.open()" aria-label="搜索（Ctrl/⌘ K）">
          <SearchIcon :size="16" class="search-button-icon" />
          <span class="search-button-text">搜索课时 / 题目</span>
          <kbd class="search-kbd">⌘K</kbd>
        </button>
        <span class="user-chip">
          <span class="lv-badge">Lv.{{ displayLevel }}</span>
          <router-link to="/profile" class="user-name" title="个人中心">{{ auth.user.nickname }}</router-link>
          <el-button size="small" @click="logout">退出</el-button>
        </span>
      </template>
      <el-button v-else type="primary" size="default" @click="$router.push('/login')">登录 / 注册</el-button>
    </el-header>
    <el-main><router-view /></el-main>
    <footer class="site-footer">
      <div class="footer-inner">
        <div>
          <b>C++ 学习平台</b>
          <div>从零开始，在浏览器里写出你的第一个 C++ 程序。</div>
        </div>
      </div>
    </footer>
    <CommandPalette ref="palette" />
    <Toaster position="top-center" rich-colors :duration="3200" />
  </el-container>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { Toaster, toast } from 'vue-sonner';
import { SearchIcon } from '@animateicons/vue/lucide';
import { useAuthStore } from './stores/auth';
import CommandPalette from './components/CommandPalette.vue';
import { useRouter } from 'vue-router';
const auth = useAuthStore();
const router = useRouter();
auth.restore();
const palette = ref<InstanceType<typeof CommandPalette> | null>(null);
// 等级以 levelInfo 为准；旧缓存无 levelInfo 时按新曲线由 xp 推导（70 XP = Lv.1）。
const displayLevel = computed(() =>
  auth.user?.levelInfo?.level ?? Math.min(100, Math.floor((auth.user?.xp || 0) / 100) + 1));
function logout() {
  auth.logout();
  toast.success('已退出登录');
  router.push('/login');
}
</script>
