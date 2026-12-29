import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Login from '../views/Login.vue';
import LearningPath from '../views/LearningPath.vue';
import Lesson from '../views/Lesson.vue';
import Admin from '../views/Admin.vue';
import Profile from '../views/Profile.vue';
import NotFound from '../views/NotFound.vue';
import { useAuthStore } from '../stores/auth';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home, meta: { requiresAuth: true } },
    { path: '/login', component: Login },
    // 全部页面必须登录，只有登录页公开（后端接口同步校验）。
    { path: '/path', component: LearningPath, meta: { requiresAuth: true } },
    { path: '/lesson/:slug', component: Lesson, meta: { requiresAuth: true } },
    { path: '/admin', component: Admin, meta: { requiresAuth: true } },
    { path: '/profile', component: Profile, meta: { requiresAuth: true } },
    { path: '/:pathMatch(.*)*', component: NotFound, meta: { requiresAuth: true } },
  ],
});

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return true;
  const auth = useAuthStore();
  await auth.restore();
  if (auth.user) return true;
  return { path: '/login', query: { redirect: to.fullPath } };
});

export default router;
