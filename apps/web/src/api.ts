import axios from 'axios';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });
api.interceptors.request.use((c) => {
  const t = localStorage.getItem('token');
  if (t) { c.headers.Authorization = `Bearer ${t}`; c.headers['X-Auth-Token'] = t; }
  return c;
});
api.interceptors.response.use(
  (r) => r,
  (error) => {
    const status = error?.response?.status;
    const url: string = error?.config?.url || '';
    // 登录/注册接口自身的 401 是凭据错误，留在当前页提示，不跳登录（防循环）。
    const isAuthEntry = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthEntry) {
      localStorage.removeItem('token');
      // 通知 auth store 清掉内存里的 user（api 不能直接 import store，会循环依赖）。
      window.dispatchEvent(new Event('auth:unauthorized'));
      if (window.location.pathname !== '/login') {
        const redirect = window.location.pathname + window.location.search;
        window.location.assign('/login?redirect=' + encodeURIComponent(redirect));
      }
    }
    return Promise.reject(error);
  },
);
export default api;
