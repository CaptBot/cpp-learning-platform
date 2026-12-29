<template>
  <div class="page auth-page">
    <el-card class="auth-card">
      <div class="auth-brand">
        <span class="logo-mark">&lt;/&gt;</span>
        <h2>{{ mode === 'login' ? '登录' : '注册' }}</h2>
        <p>{{ mode === 'login' ? '登录后学习进度自动保存' : '凭激活码注册，一个激活码一个账号' }}</p>
      </div>
      <el-form @submit.prevent="submit">
        <el-form-item label="邮箱"><el-input v-model="email" placeholder="you@example.com" :disabled="submitting" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="password" type="password" show-password placeholder="请输入密码" :disabled="submitting" /></el-form-item>
        <el-form-item v-if="mode === 'register'" label="昵称"><el-input v-model="nickname" placeholder="显示在学习路线上的名字" :disabled="submitting" /></el-form-item>
        <el-form-item v-if="mode === 'register'" label="激活码">
          <ActivationCodeInput v-model="activationCode" />
          <p class="auth-hint">一个激活码注册一个账号，由管理员发放；可直接粘贴整串激活码。</p>
        </el-form-item>
        <el-button type="primary" native-type="submit" :disabled="submitting" :loading="submitting">
          {{ submitting ? (mode === 'login' ? '登录中…' : '注册中…') : (mode === 'login' ? '登录' : '注册') }}
        </el-button>
        <el-button class="auth-switch" link :disabled="submitting" @click="switchMode">{{ mode === 'login' ? '没有账号？去注册' : '已有账号？去登录' }}</el-button>
      </el-form>
      <p v-if="err" class="auth-error">{{ err }}</p>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { toast } from 'vue-sonner';
import ActivationCodeInput from '../components/ActivationCodeInput.vue';
const auth = useAuthStore(); const router = useRouter(); const route = useRoute();
const mode = ref('login'); const email = ref(''); const password = ref(''); const nickname = ref(''); const activationCode = ref(''); const err = ref('');
const submitting = ref(false);
// 输入时清掉旧错误，避免改对了还挂着上次的报错。
watch([email, password, nickname, activationCode], () => { err.value = ''; });
function switchMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login';
  err.value = '';
}
function fail(msg: string) {
  err.value = msg;
  toast.error(msg);
}
async function submit() {
  if (submitting.value) return;
  err.value = '';
  const mail = email.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { fail('请输入正确的邮箱地址'); return; }
  if (mode.value === 'register') {
    if (password.value.length < 6) { fail('密码至少 6 位'); return; }
    if (!nickname.value.trim()) { fail('请输入昵称'); return; }
    // 激活码须填满 12 位（未满时 v-model 含 '_' 占位，按有效字符计数）。
    const filled = activationCode.value.replace(/^CPP-/, '').replace(/[^A-Z0-9]/gi, '').length;
    if (filled !== 12) { fail('请把激活码填完整（共 12 位）'); return; }
  } else if (!password.value) {
    fail('请输入密码');
    return;
  }
  submitting.value = true;
  try {
    if (mode.value === 'login') { await auth.login(mail, password.value); toast.success('登录成功，欢迎回来'); }
    else { await auth.register(mail, password.value, nickname.value.trim(), activationCode.value); toast.success('注册成功，开始你的 C++ 学习路线'); }
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect : '/path';
    router.push(redirect);
  } catch (e: any) {
    err.value = e.response?.data?.message || (mode.value === 'login' ? '登录失败，请重试' : '注册失败，请重试');
    toast.error(err.value);
  } finally {
    submitting.value = false;
  }
}
</script>
