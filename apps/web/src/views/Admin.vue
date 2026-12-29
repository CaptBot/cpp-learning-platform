<template>
  <div class="page">
    <div class="page-head">
      <h1>管理后台</h1>
      <p>AI 私人教师配置、激活码、课程结构排序、题目管理与批量导入、用户列表。</p>
    </div>
    <div v-if="!auth.ready" class="panel admin-gate">
      <p>正在确认登录状态…</p>
    </div>
    <div v-else-if="!auth.user || auth.user.role !== 'admin'" class="panel admin-gate">
      <p>需要管理员账号登录后才能使用管理后台。</p>
      <el-button type="primary" @click="$router.push('/login')">去登录</el-button>
    </div>
    <div v-else>
      <div v-if="loadError" class="panel load-error admin-load-error">
        <p>{{ loadError }}</p>
        <el-button type="primary" @click="load">重试加载</el-button>
      </div>
      <div class="admin-section" style="margin-top:0">
        <h3><SparklesIcon :size="17" class="head-icon" />AI 私人教师配置</h3>
        <p class="admin-hint">填 OpenAI 兼容的 chat completions 完整地址和模型名，把服务商给的 API Key 粘进来保存即可，学生课堂页的 AI 教师立即生效。Key 只保存在服务器数据库，后台不会回显完整 Key。</p>
        <div class="panel ai-config-panel">
          <div class="ai-config-row">
            <span class="ai-config-label">启用 AI 教师</span>
            <el-switch v-model="aiConfig.enabled" :disabled="aiConfigBusy" />
            <span class="admin-row-sub">{{ aiConfig.enabled ? '已启用' : '未启用' }}<template v-if="aiConfigSource === 'env'">（当前来自环境变量，保存后以这里为准）</template></span>
          </div>
          <div class="ai-config-row">
            <span class="ai-config-label">API URL</span>
            <el-input v-model="aiConfig.apiUrl" :disabled="aiConfigBusy" placeholder="https://服务商地址/v1/chat/completions" />
          </div>
          <div class="ai-config-row">
            <span class="ai-config-label">模型名</span>
            <el-input v-model="aiConfig.model" :disabled="aiConfigBusy" placeholder="如 gpt-4o-mini / deepseek-chat（服务商给的模型名）" />
          </div>
          <div class="ai-config-row">
            <span class="ai-config-label">API Key</span>
            <el-input
              v-model="aiConfig.apiKey"
              type="password"
              show-password
              autocomplete="new-password"
              :disabled="aiConfigBusy"
              :placeholder="aiHasKey ? `已配置（${aiKeyMask}），留空保存表示不修改` : '粘贴 API Key'"
            />
          </div>
          <div class="ai-config-actions">
            <el-button type="primary" :loading="aiSaving" :disabled="aiConfigBusy" @click="saveAiConfig">保存配置</el-button>
            <el-button :loading="aiTesting" :disabled="aiConfigBusy" @click="testAiConfig">测试连接</el-button>
            <span v-if="aiTestResult" class="ai-test-result" :class="{ 'is-error': aiTestError }">{{ aiTestResult }}</span>
          </div>
        </div>
      </div>

      <div class="admin-section">
        <h3><RouteIcon :size="17" class="head-icon" />课程结构排序</h3>
        <p class="admin-hint">拖拽手柄或用上下按钮调整顺序，松手即保存；学习路线与课堂页按此顺序展示。</p>
        <div v-for="course in courseDetails" :key="course.id" class="admin-course panel">
          <div class="admin-course-head">
            <span class="level-badge" :class="'level-' + course.level">Lv.{{ course.level }}</span>
            <b>{{ course.title }}</b>
          </div>
          <ReorderList :items="course.chapters" @reorder="(items) => reorderChapters(course, items)">
            <template #default="{ item: ch }">
              <div class="admin-chapter">
                <div class="admin-row-title">{{ ch.title }}<span class="admin-row-sub">{{ ch.lessons.length }} 课</span></div>
                <ReorderList :items="ch.lessons" @reorder="(items) => reorderLessons(ch, items)">
                  <template #default="{ item: l }">
                    <span class="admin-lesson-title">{{ l.title }}</span>
                    <span class="admin-row-sub">{{ l.slug }}</span>
                  </template>
                </ReorderList>
              </div>
            </template>
          </ReorderList>
        </div>
        <p v-if="!courseDetails.length" class="admin-hint">{{ loading ? '课程结构加载中…' : '暂无课程' }}</p>
      </div>

      <div class="admin-section">
        <h3><CodeXmlIcon :size="17" class="head-icon" />题目列表（可排序）</h3>
        <p v-if="loading && !problems.length" class="admin-hint">题目加载中…</p>
        <ReorderList v-else :items="problems" @reorder="reorderProblems">
          <template #default="{ item: p }">
            <span class="admin-problem-title">{{ p.title }}</span>
            <span class="admin-row-sub">{{ p.slug }} · {{ typeLabel(p.type) }} · 难度 {{ p.difficulty }}</span>
            <el-button size="small" class="admin-del" @click="openCases(p)">用例</el-button>
            <el-button size="small" type="danger" plain @click="del(p)">删除</el-button>
          </template>
        </ReorderList>
      </div>

      <div class="admin-section">
        <h3><UploadIcon :size="17" class="head-icon" />批量导入题目（JSON）</h3>
        <div
          class="dropzone"
          :class="{ 'is-dragover': importDragOver }"
          @dragover.prevent="importDragOver = true"
          @dragleave="importDragOver = false"
          @drop.prevent="onImportDrop"
          @click="fileInput?.click()"
        >
          <FileUpIcon :size="26" class="dropzone-icon" />
          <p>把题目 JSON 文件拖到这里，或点击选择文件</p>
          <p class="dropzone-sub">数组或 { "problems": [...] }，最多 200 道；按 slug 新增或更新</p>
          <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImportSelect" />
        </div>
        <details class="import-sample">
          <summary>查看 JSON 格式示例</summary>
          <pre>{{ IMPORT_SAMPLE }}</pre>
        </details>
        <div v-if="importPreview" class="import-preview panel">
          <div class="panel-body">
            <p v-if="importPreview.fatal" class="import-error">{{ importPreview.fatal }}</p>
            <template v-else>
              <p>
                文件 <b>{{ importFileName }}</b>：可导入 <b>{{ importPreview.problems.length }}</b> 道
                <span v-if="importPreview.errors.length">，<span class="import-error">{{ importPreview.errors.length }} 道有问题将被跳过</span></span>
              </p>
              <ul class="import-slugs">
                <li v-for="p in importPreview.problems.slice(0, 20)" :key="p.slug">{{ p.slug }}（{{ p.title }}）</li>
                <li v-if="importPreview.problems.length > 20">…等共 {{ importPreview.problems.length }} 道</li>
              </ul>
              <ul v-if="importPreview.errors.length" class="import-errors">
                <li v-for="(e, i) in importPreview.errors" :key="i">{{ e.slug }}：{{ e.error }}</li>
              </ul>
              <div v-if="importResult" class="import-result">
                <p>
                  导入结果：新增 <b>{{ importResult.created }}</b> 道，更新 <b>{{ importResult.updated }}</b> 道
                  <span v-if="importResult.failed.length" class="import-error">，失败 {{ importResult.failed.length }} 道</span>
                </p>
                <ul v-if="importResult.failed.length" class="import-errors">
                  <li v-for="(e, i) in importResult.failed" :key="i">{{ e.slug }}：{{ e.error }}</li>
                </ul>
                <p v-if="importResult.failed.length && !importResult.created && !importResult.updated" class="import-error">
                  全部导入失败，预览已保留：修正文件后重新选择，或关闭预览。
                </p>
              </div>
              <div class="import-actions">
                <el-button v-if="!importResult" type="primary" :disabled="!importPreview.problems.length || importing" @click="confirmImport">
                  {{ importing ? '导入中…' : `确认导入 ${importPreview.problems.length} 道` }}
                </el-button>
                <el-button @click="clearImport">{{ importResult ? '关闭预览' : '取消' }}</el-button>
              </div>
            </template>
          </div>
        </div>
      </div>

      <div class="admin-section">
        <h3>新增题目</h3>
        <el-form label-width="80px" style="max-width:560px">
          <el-form-item label="Slug"><el-input v-model="f.slug" /></el-form-item>
          <el-form-item label="标题"><el-input v-model="f.title" /></el-form-item>
          <el-form-item label="类型"><el-select v-model="f.type"><el-option value="fill" label="填空" /><el-option value="fix" label="纠错" /><el-option value="code" label="独立编程" /></el-select></el-form-item>
          <el-form-item label="题面"><el-input v-model="f.statement_md" type="textarea" /></el-form-item>
          <el-form-item label="起始代码"><el-input v-model="f.starter_code" type="textarea" /></el-form-item>
          <el-form-item label="测试用例">
            <div class="case-rows">
              <p class="admin-hint case-hint">至少 1 组；期望输出必填，输入可留空。判题逐组比对输出（忽略首尾空白）。</p>
              <div v-for="(c, i) in formCases" :key="i" class="case-row">
                <div class="case-row-head">
                  <b>用例 {{ i + 1 }}</b>
                  <el-button size="small" type="danger" plain :disabled="formCases.length <= 1 || adding" @click="formCases.splice(i, 1)">删除</el-button>
                </div>
                <label>输入 stdin<el-input v-model="c.stdin" type="textarea" :rows="2" placeholder="程序读入的内容（可留空）" /></label>
                <label>期望输出<el-input v-model="c.expected_stdout" type="textarea" :rows="2" placeholder="程序应输出的内容（必填）" /></label>
              </div>
              <el-button size="small" :disabled="adding" @click="formCases.push({ stdin: '', expected_stdout: '' })">+ 添加一组用例</el-button>
            </div>
          </el-form-item>
          <el-button type="primary" :disabled="adding" @click="add">{{ adding ? '新增中…' : '新增' }}</el-button>
        </el-form>
      </div>

      <div class="admin-section">
        <h3><KeyRoundIcon :size="17" class="head-icon" />激活码</h3>
        <p class="admin-hint">
          注册必须凭激活码，一个激活码只能注册一个账号。
          <template v-if="codesLoaded">
            未使用 <b><NumberFlow :value="unusedCodeCount" /></b> 个 · 已使用 <b><NumberFlow :value="usedCodeCount" /></b> 个 · 共 <b><NumberFlow :value="allCodeCount" /></b> 个。
          </template>
          <template v-else>激活码统计加载中…</template>
        </p>
        <div class="code-gen">
          <el-input-number v-model="genCount" :min="1" :max="100" controls-position="right" @change="normalizeGenCount" />
          <el-input v-model="genNote" placeholder="备注（可选，如：2026级1班）" maxlength="100" class="code-gen-note" />
          <el-button type="primary" :disabled="generating || !genCount" @click="generateCodes">
            {{ generating ? '生成中…' : `生成 ${genCount ?? 1} 个` }}
          </el-button>
          <el-button :disabled="!codesLoaded || !unusedCodeCount || copyingUnused" @click="copyUnusedCodes">{{ copyingUnused ? '复制中…' : '复制全部未使用' }}</el-button>
        </div>
        <el-radio-group v-model="codeFilter" size="small" class="code-filter" @change="onCodeFilterChange">
          <el-radio-button value="all">全部</el-radio-button>
          <el-radio-button value="unused">未使用</el-radio-button>
          <el-radio-button value="used">已使用</el-radio-button>
        </el-radio-group>
        <div class="table-scroll">
        <el-table v-loading="codesLoading" :data="codes" style="width:100%" max-height="420" empty-text="暂无数据">
          <el-table-column label="激活码" min-width="210">
            <template #default="{ row }"><span class="code-text">{{ row.code }}</span></template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag v-if="row.used_at" type="info" size="small">已使用</el-tag>
              <el-tag v-else type="success" size="small">未使用</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="note" label="备注" min-width="110" />
          <el-table-column label="使用者" min-width="170">
            <template #default="{ row }">
              <span v-if="row.used_by_email">{{ row.used_by_nickname }}（{{ row.used_by_email }}）</span>
              <span v-else class="admin-row-sub">—</span>
            </template>
          </el-table-column>
          <el-table-column label="生成时间" width="150">
            <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button size="small" @click="copyCode(row.code)">复制</el-button>
              <el-button v-if="!row.used_at" size="small" type="danger" plain @click="delCode(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        </div>
        <el-pagination
          v-if="codeTotal > codePageSize"
          class="admin-pagination"
          layout="prev, pager, next, total"
          :total="codeTotal"
          :page-size="codePageSize"
          :current-page="codePage"
          @current-change="onCodePageChange"
        />
        <p v-if="codesLoaded && !allCodeCount" class="admin-hint">还没有激活码，先生成一批发给学生。</p>
      </div>

      <div class="admin-section">
        <h3><UsersIcon :size="17" class="head-icon" />用户<span v-if="usersLoaded" class="admin-row-sub"> 共 {{ userTotal }} 人</span></h3>
        <div class="table-scroll">
        <el-table v-loading="loading && !usersLoaded" :data="users" style="width:100%" empty-text="暂无数据">
          <el-table-column prop="nickname" label="昵称" min-width="110" />
          <el-table-column prop="email" label="邮箱" min-width="200" />
          <el-table-column prop="role" label="角色" width="90" />
          <el-table-column prop="xp" label="XP" width="80" />
          <el-table-column label="等级" width="80">
            <template #default="{ row }">Lv.{{ Math.min(100, Math.floor((row.xp || 0) / 100) + 1) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="110">
            <template #default="{ row }">
              <el-button v-if="row.role !== 'admin'" size="small" type="danger" plain :loading="deletingUserId === row.id" :disabled="!!deletingUserId" @click="delUser(row)">删除</el-button>
              <span v-else class="admin-row-sub">管理员不可删</span>
            </template>
          </el-table-column>
        </el-table>
        </div>
      </div>
    </div>

    <el-dialog v-model="casesOpen" :title="casesProblem ? `测试用例 · ${casesProblem.title}` : '测试用例'" width="min(640px, 92vw)">
      <p v-if="casesLoading" class="admin-hint">用例加载中…</p>
      <p v-else-if="casesError" class="admin-hint">{{ casesError }} <el-button size="small" @click="casesProblem && openCases(casesProblem)">重试</el-button></p>
      <template v-else>
        <p v-if="!cases.length" class="admin-hint">暂无测试用例：没有用例的题目提交判题会报错，请在下方添加。</p>
        <div v-for="(c, i) in cases" :key="c.id" class="case-row">
          <div class="case-row-head">
            <b>用例 {{ i + 1 }}</b>
            <el-button size="small" type="danger" plain :disabled="deletingCaseId === c.id" @click="delCase(c)">删除</el-button>
          </div>
          <label>输入 stdin<pre class="case-preview">{{ c.stdin || '（空）' }}</pre></label>
          <label>期望输出<pre class="case-preview">{{ c.expected_stdout }}</pre></label>
        </div>
        <div class="case-row case-new">
          <div class="case-row-head"><b>新增一组</b></div>
          <label>输入 stdin<el-input v-model="newCase.stdin" type="textarea" :rows="2" placeholder="程序读入的内容（可留空）" /></label>
          <label>期望输出<el-input v-model="newCase.expected_stdout" type="textarea" :rows="2" placeholder="程序应输出的内容（必填）" /></label>
          <el-button type="primary" size="small" :disabled="addingCase" @click="addCase">{{ addingCase ? '添加中…' : '添加用例' }}</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import NumberFlow from '@number-flow/vue';
import { ElMessageBox } from 'element-plus';
import { toast } from 'vue-sonner';
import { CodeXmlIcon, FileUpIcon, KeyRoundIcon, RouteIcon, SparklesIcon, UploadIcon, UsersIcon } from '@animateicons/vue/lucide';
import api from '../api';
import { useAuthStore } from '../stores/auth';
import ReorderList from '../components/ReorderList.vue';
import { IMPORT_SAMPLE, parseImportText, type ImportPreview } from '../utils/importProblems';

const auth = useAuthStore();
const problems = ref<any[]>([]);
const users = ref<any[]>([]);
const userTotal = ref(0);
const usersLoaded = ref(false);
const deletingUserId = ref('');
const courseDetails = ref<any[]>([]);
const loading = ref(true);
const loadError = ref('');
const adding = ref(false);
// 激活码：计数与分页都走后端，不再用当前页数据推算总数。
const codes = ref<any[]>([]);
const codesLoaded = ref(false);
const codesLoading = ref(false);
const codeTotal = ref(0);
const unusedCodeCount = ref(0);
const usedCodeCount = ref(0);
const allCodeCount = ref(0);
const codePage = ref(1);
const codePageSize = 20;
const genCount = ref<number | null>(10);
const genNote = ref('');
const generating = ref(false);
const copyingUnused = ref(false);
const codeFilter = ref<'all' | 'unused' | 'used'>('all');
let codesSeq = 0;
const f = ref({ slug: '', title: '', type: 'code', statement_md: '', starter_code: '' });
const formCases = ref<{ stdin: string; expected_stdout: string }[]>([{ stdin: '', expected_stdout: '' }]);
// 题目用例对话框
const casesOpen = ref(false);
const casesProblem = ref<any>(null);
const cases = ref<any[]>([]);
const casesLoading = ref(false);
const casesError = ref('');
const newCase = ref({ stdin: '', expected_stdout: '' });
const addingCase = ref(false);
const deletingCaseId = ref('');
let casesSeq = 0;
// AI 私人教师配置：Key 只写不读，页面只拿到 hasKey + 掩码。
const aiConfig = ref({ enabled: false, apiUrl: '', model: '', apiKey: '' });
const aiHasKey = ref(false);
const aiKeyMask = ref('');
const aiConfigSource = ref('');
const aiSaving = ref(false);
const aiTesting = ref(false);
const aiTestResult = ref('');
const aiTestError = ref(false);
const aiConfigBusy = ref(false); // 保存/测试任一进行中时禁用表单

const importDragOver = ref(false);
const importing = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const importFileName = ref('');
const importPreview = ref<ImportPreview | null>(null);
const importResult = ref<{ created: number; updated: number; failed: { slug: string; error: string }[] } | null>(null);

function typeLabel(t: string) {
  return ({ fill: '填空', fix: '纠错', code: '独立编程' } as any)[t] || t;
}

async function fetchCodes() {
  const seq = ++codesSeq;
  codesLoading.value = true;
  try {
    const params: Record<string, any> = {
      limit: codePageSize,
      offset: (codePage.value - 1) * codePageSize,
    };
    if (codeFilter.value !== 'all') params.status = codeFilter.value;
    const { data } = await api.get('/admin/activation-codes', { params });
    if (seq !== codesSeq) return;
    codes.value = data.items || [];
    codeTotal.value = data.total ?? codes.value.length;
    unusedCodeCount.value = data.unused ?? 0;
    usedCodeCount.value = data.used ?? 0;
    allCodeCount.value = data.all ?? codeTotal.value;
    codesLoaded.value = true;
  } catch (e: any) {
    if (seq === codesSeq) {
      toast.error(e?.response?.data?.message || '激活码列表加载失败');
      if (!codesLoaded.value) loadError.value = '激活码列表加载失败，显示的可能不是最新数据。';
    }
  } finally {
    if (seq === codesSeq) codesLoading.value = false;
  }
}
function onCodeFilterChange() {
  codePage.value = 1;
  fetchCodes();
}
function onCodePageChange(page: number) {
  codePage.value = page;
  fetchCodes();
}

async function fetchAiConfig() {
  const { data } = await api.get('/admin/ai-config');
  aiConfig.value = { enabled: !!data.enabled, apiUrl: data.apiUrl || '', model: data.model || '', apiKey: '' };
  aiHasKey.value = !!data.hasKey;
  aiKeyMask.value = data.keyMask || '';
  aiConfigSource.value = data.source || '';
}
async function saveAiConfig() {
  if (aiConfigBusy.value) return;
  if (aiConfig.value.enabled && !aiConfig.value.apiUrl.trim()) {
    toast.warning('启用前请先填写 API URL');
    return;
  }
  aiSaving.value = true; aiConfigBusy.value = true;
  try {
    const { data } = await api.put('/admin/ai-config', {
      enabled: aiConfig.value.enabled,
      apiUrl: aiConfig.value.apiUrl.trim(),
      model: aiConfig.value.model.trim(),
      apiKey: aiConfig.value.apiKey.trim(), // 留空 = 不改已存 Key
    });
    aiConfig.value.apiKey = '';
    aiHasKey.value = !!data.hasKey;
    aiKeyMask.value = data.keyMask || '';
    aiConfigSource.value = data.source || 'db';
    toast.success(data.enabled ? 'AI 配置已保存，教师已启用' : 'AI 配置已保存（当前未启用）');
  } catch (e: any) {
    toast.error(e?.response?.data?.message || 'AI 配置保存失败');
  } finally {
    aiSaving.value = false; aiConfigBusy.value = false;
  }
}
async function testAiConfig() {
  if (aiConfigBusy.value) return;
  if (!aiConfig.value.apiUrl.trim()) {
    toast.warning('先填写 API URL 再测试连接');
    return;
  }
  aiTesting.value = true; aiConfigBusy.value = true;
  aiTestResult.value = ''; aiTestError.value = false;
  try {
    // 用当前表单值测试（Key 留空则用已保存的），不用先保存。
    const { data } = await api.post('/admin/ai-config/test', {
      apiUrl: aiConfig.value.apiUrl.trim(),
      model: aiConfig.value.model.trim(),
      apiKey: aiConfig.value.apiKey.trim(),
    });
    aiTestResult.value = `连接成功${data.model ? `（${data.model}）` : ''}：${data.reply || ''}`;
    toast.success('AI 连接测试成功');
  } catch (e: any) {
    aiTestError.value = true;
    aiTestResult.value = e?.response?.data?.message || '连接测试失败，请检查 URL / 模型名 / Key';
    toast.error('AI 连接测试失败');
  } finally {
    aiTesting.value = false; aiConfigBusy.value = false;
  }
}

async function load() {
  await auth.restore();
  if (!auth.user || auth.user.role !== 'admin') { loading.value = false; return; }
  loading.value = true;
  loadError.value = '';
  const errors: string[] = [];
  await Promise.all([
    fetchAiConfig().catch(() => errors.push('AI 配置')),
    fetchCodes(),
    (async () => {
      try { problems.value = (await api.get('/admin/problems')).data; }
      catch { errors.push('题目列表'); }
    })(),
    (async () => {
      try { await fetchUsers(); } catch { errors.push('用户列表'); }
    })(),
    (async () => {
      try {
        const courses = (await api.get('/admin/courses')).data;
        const settled = await Promise.allSettled(
          (Array.isArray(courses) ? courses : []).map((c: any) => api.get('/courses/' + c.slug)),
        );
        courseDetails.value = settled
          .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && r.value.data && !r.value.data.error)
          .map((r) => r.value.data);
      } catch { errors.push('课程结构'); }
    })(),
  ]);
  loading.value = false;
  if (errors.length) loadError.value = `${errors.join('、')}加载失败，显示的可能不是最新数据。`;
}

// 排序保存按列表串行化 + 序号：快速连拖时请求排队执行，
// 旧请求失败不回滚覆盖新顺序，只有最新一次失败才回滚。
const reorderChains = new Map<string, Promise<void>>();
const reorderSeqs = new Map<string, number>();
function persistReorder(key: string, type: string, items: any[], rollback: () => void) {
  const seq = (reorderSeqs.get(key) || 0) + 1;
  reorderSeqs.set(key, seq);
  const prev = reorderChains.get(key) || Promise.resolve();
  const run = prev.then(async () => {
    try {
      await api.put('/admin/reorder', { type, ids: items.map((x) => x.id) });
      if (reorderSeqs.get(key) === seq) toast.success('排序已保存');
    } catch (e: any) {
      if (reorderSeqs.get(key) === seq) {
        rollback();
        toast.error(e?.response?.data?.message || '排序保存失败，已恢复原顺序');
      }
    }
  });
  reorderChains.set(key, run);
}
function reorderChapters(course: any, items: any[]) {
  const prev = course.chapters;
  course.chapters = items;
  persistReorder('chapters-' + course.id, 'chapters', items, () => { course.chapters = prev; });
}
function reorderLessons(chapter: any, items: any[]) {
  const prev = chapter.lessons;
  chapter.lessons = items;
  persistReorder('lessons-' + chapter.id, 'lessons', items, () => { chapter.lessons = prev; });
}
function reorderProblems(items: any[]) {
  const prev = problems.value;
  problems.value = items;
  persistReorder('problems', 'problems', items, () => { problems.value = prev; });
}

async function add() {
  if (adding.value) return;
  const slug = f.value.slug.trim();
  if (!slug || !/^[a-z0-9][a-z0-9-_]*$/i.test(slug)) { toast.warning('Slug 必填，且只能以字母/数字开头、可含 - _'); return; }
  if (!f.value.title.trim()) { toast.warning('标题必填'); return; }
  if (!f.value.statement_md.trim()) { toast.warning('题面必填'); return; }
  if (!formCases.value.length) { toast.warning('至少添加 1 组测试用例'); return; }
  const badCase = formCases.value.findIndex((c) => !c.expected_stdout.trim());
  if (badCase >= 0) { toast.warning(`用例 ${badCase + 1} 的期望输出不能为空`); return; }
  adding.value = true;
  let created: any = null;
  try {
    created = (await api.post('/admin/problems', { ...f.value, slug, title: f.value.title.trim() })).data;
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '新增题目失败');
    adding.value = false;
    return;
  }
  // 题目已建：逐组存用例，失败明确报哪组，不重复建题，表单保留供修正后去「用例」补。
  const failed: number[] = [];
  for (let i = 0; i < formCases.value.length; i++) {
    try {
      await api.post(`/admin/problems/${created.id}/testcases`, {
        stdin: formCases.value[i].stdin,
        expected_stdout: formCases.value[i].expected_stdout,
        sort_order: i,
      });
    } catch { failed.push(i + 1); }
  }
  // 立即把新题并入列表并后台校准顺序，不等整页 load() 的其它请求。
  if (!problems.value.some((p) => p.id === created.id)) problems.value = [...problems.value, created];
  api.get('/admin/problems').then((r) => { problems.value = r.data; }).catch(() => {});
  adding.value = false;
  if (failed.length) {
    toast.error(`题目「${created.title}」已建，但用例 ${failed.join('、')} 保存失败，请在题目列表点「用例」补加，不要重复建题`);
    return;
  }
  toast.success(`题目「${created.title}」已新增（含 ${formCases.value.length} 组用例）`);
  f.value = { slug: '', title: '', type: 'code', statement_md: '', starter_code: '' };
  formCases.value = [{ stdin: '', expected_stdout: '' }];
}

async function openCases(p: any) {
  casesProblem.value = p;
  casesOpen.value = true;
  casesError.value = '';
  casesLoading.value = true;
  newCase.value = { stdin: '', expected_stdout: '' };
  const seq = ++casesSeq;
  try {
    const data = (await api.get(`/admin/problems/${p.id}/testcases`)).data;
    if (seq !== casesSeq) return;
    cases.value = Array.isArray(data) ? data : [];
  } catch (e: any) {
    if (seq !== casesSeq) return;
    cases.value = [];
    casesError.value = e?.response?.data?.message || '用例加载失败';
  } finally {
    if (seq === casesSeq) casesLoading.value = false;
  }
}
async function addCase() {
  if (addingCase.value || !casesProblem.value) return;
  if (!newCase.value.expected_stdout.trim()) { toast.warning('期望输出不能为空'); return; }
  addingCase.value = true;
  try {
    const { data } = await api.post(`/admin/problems/${casesProblem.value.id}/testcases`, {
      stdin: newCase.value.stdin,
      expected_stdout: newCase.value.expected_stdout,
      sort_order: cases.value.length,
    });
    cases.value = [...cases.value, data];
    newCase.value = { stdin: '', expected_stdout: '' };
    toast.success('用例已添加');
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '添加用例失败');
  } finally {
    addingCase.value = false;
  }
}
async function delCase(c: any) {
  if (deletingCaseId.value) return;
  try {
    await ElMessageBox.confirm('确定删除这组测试用例吗？删除后不可恢复。', '删除用例', {
      confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning',
    });
  } catch { return; }
  deletingCaseId.value = c.id;
  try {
    await api.delete('/admin/testcases/' + c.id);
    cases.value = cases.value.filter((x) => x.id !== c.id);
    toast.success('用例已删除');
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '删除用例失败');
  } finally {
    deletingCaseId.value = '';
  }
}
async function fetchUsers() {
  const data = (await api.get('/admin/users')).data;
  users.value = Array.isArray(data) ? data : data.items || [];
  userTotal.value = Array.isArray(data) ? data.length : data.total ?? users.value.length;
  usersLoaded.value = true;
}
async function delUser(row: any) {
  if (deletingUserId.value) return;
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${row.nickname}」（${row.email}）吗？将删除其学习进度、提交记录、打卡和经验记录，不可恢复。已使用的激活码会保留，但使用者会清空。`,
      '删除用户',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch { return; }
  deletingUserId.value = row.id;
  try {
    await api.delete('/admin/users/' + row.id);
    toast.success(`用户「${row.nickname}」已删除`);
    await fetchUsers();
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '删除用户失败');
  } finally {
    deletingUserId.value = '';
  }
}
async function del(p: any) {
  try {
    await ElMessageBox.confirm(`确定删除题目「${p.title}」（${p.slug}）吗？删除后不可恢复。`, '删除题目', {
      confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning',
    });
  } catch { return; }
  try {
    await api.delete('/admin/problems/' + p.id);
    problems.value = problems.value.filter((x) => x.id !== p.id);
    toast.success(`题目「${p.title}」已删除`);
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '删除失败');
  }
}

async function readImportFile(file: File) {
  importFileName.value = file.name;
  importResult.value = null;
  if (!/\.json$/i.test(file.name)) {
    importPreview.value = { problems: [], errors: [], fatal: '只支持 .json 文件' };
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    importPreview.value = { problems: [], errors: [], fatal: '文件超过 2MB，已拒绝' };
    return;
  }
  importPreview.value = parseImportText(await file.text());
}
function onImportDrop(e: DragEvent) {
  importDragOver.value = false;
  const file = e.dataTransfer?.files?.[0];
  if (file) readImportFile(file);
}
function onImportSelect(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) readImportFile(file);
  (e.target as HTMLInputElement).value = '';
}
function clearImport() {
  importPreview.value = null;
  importFileName.value = '';
  importResult.value = null;
}
async function confirmImport() {
  if (!importPreview.value?.problems.length || importing.value) return;
  importing.value = true;
  try {
    const { data } = await api.post('/admin/import/problems', { problems: importPreview.value.problems });
    const failed = data.failed || [];
    if (failed.length) {
      // 有失败（含全部失败）保留预览并展示失败明细，不只弹 toast。
      importResult.value = { created: data.created || 0, updated: data.updated || 0, failed };
      toast.warning(`导入完成：新增 ${data.created}，更新 ${data.updated}，失败 ${failed.length}，明细见预览区`);
    } else {
      toast.success(`导入完成：新增 ${data.created} 道，更新 ${data.updated} 道`);
      clearImport();
    }
    load();
  } catch (e: any) {
    // 请求本身失败也保留预览，可直接重试。
    toast.error(e?.response?.data?.message || '导入失败，预览已保留，可重试');
  } finally {
    importing.value = false;
  }
}

function fmtTime(t: string) {
  if (!t) return '—';
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
async function copyText(text: string, okMsg: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMsg);
  } catch {
    toast.error('复制失败，请手动选中复制');
  }
}
function copyCode(code: string) { copyText(code, `已复制激活码 ${code}`); }
async function copyUnusedCodes() {
  if (copyingUnused.value) return;
  copyingUnused.value = true;
  try {
    // 复制全部未使用走专用接口，不受列表分页影响。
    const { data } = await api.get('/admin/activation-codes/unused-codes');
    const list: string[] = data.codes || [];
    if (!list.length) { toast.warning('没有未使用的激活码'); return; }
    await copyText(list.join('\n'), `已复制 ${list.length} 个未使用激活码`);
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '获取未使用激活码失败');
  } finally {
    copyingUnused.value = false;
  }
}
function normalizeGenCount(v: number | null | undefined) {
  if (!v || v < 1) genCount.value = 1;
  else if (v > 100) genCount.value = 100;
}
async function generateCodes() {
  if (generating.value || !genCount.value) return;
  generating.value = true;
  try {
    const count = Math.min(100, Math.max(1, Math.round(genCount.value)));
    const { data } = await api.post('/admin/activation-codes', { count, note: genNote.value.trim() });
    toast.success(`已生成 ${(data.created || []).length} 个激活码`);
    genNote.value = '';
    codeFilter.value = 'unused';
    codePage.value = 1;
    await fetchCodes();
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '生成失败');
  } finally {
    generating.value = false;
  }
}
async function delCode(row: any) {
  try {
    await ElMessageBox.confirm(`确定删除未使用的激活码 ${row.code} 吗？删除后不可恢复。`, '删除激活码', {
      confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning',
    });
  } catch { return; }
  try {
    await api.delete('/admin/activation-codes/' + row.id);
    toast.success(`激活码 ${row.code} 已删除`);
    // 删完当前页最后一条时回退一页，避免停在空页。
    if (codes.value.length === 1 && codePage.value > 1) codePage.value -= 1;
    await fetchCodes();
  } catch (e: any) {
    toast.error(e?.response?.data?.message || '删除失败');
  }
}

onMounted(load);
</script>
