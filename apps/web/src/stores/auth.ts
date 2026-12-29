import { defineStore } from 'pinia';
import { ref } from 'vue';
import api from '../api';
export const useAuthStore = defineStore('auth', () => {
  const user = ref<any>(null);
  const ready = ref(false);
  let restorePromise: Promise<void> | null = null;
  // api.ts 的 401 拦截器清 token 后发此事件，这里同步清内存 user。
  window.addEventListener('auth:unauthorized', () => { user.value = null; });
  async function login(email: string, password: string) {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', data.token);
    user.value = data.user;
    ready.value = true;
  }
  async function register(email: string, password: string, nickname: string, activationCode: string) {
    const { data } = await api.post('/auth/register', { email, password, nickname, activation_code: activationCode });
    localStorage.setItem('token', data.token);
    user.value = data.user;
    ready.value = true;
  }
  function logout() { localStorage.removeItem('token'); user.value = null; }
  function restore(): Promise<void> {
    // Idempotent: App and views may all await this; a view that checks
    // auth.user before restore finishes would wrongly treat a logged-in
    // user as logged out on full-page refresh (admin page stuck loading).
    if (!restorePromise) {
      restorePromise = (async () => {
        try {
          if (localStorage.getItem('token')) {
            try {
              user.value = (await api.get('/auth/me')).data;
            } catch (e: any) {
              // 只有 401（token 失效）才登出；断网/500 保留 token，
              // 网络恢复后下一次 restore 还能把登录态找回来。
              if (e?.response?.status === 401) logout();
            }
          }
        } finally { ready.value = true; }
      })();
      // 未拿到 user 但 token 还在（断网/500）时允许下次调用重试，
      // 否则缓存的 promise 会让登录态永远恢复不了。
      restorePromise.then(() => {
        if (!user.value && localStorage.getItem('token')) restorePromise = null;
      });
    }
    return restorePromise;
  }
  /** 强制重新拉 /auth/me（完成课时后刷新 XP/等级用）；失败保留现有 user。 */
  async function refresh() {
    if (!localStorage.getItem('token')) return;
    try {
      user.value = (await api.get('/auth/me')).data;
      ready.value = true;
    } catch (e: any) {
      if (e?.response?.status === 401) logout();
    }
  }
  return { user, ready, login, register, logout, restore, refresh };
});
