<div align="center">

# C++ 学习平台

**打开浏览器，从零基础学到综合实战：系统化课程 · 在线判题 · AI 私人教师**

[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-e0234e?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ed?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![C++17](https://img.shields.io/badge/Judge-C%2B%2B17-00599c?logo=cplusplus&logoColor=white)](https://isocpp.org/)

</div>

面向大学生的交互式 C++ 在线学习平台。讲解、编码、运行、判题、AI 答疑全部在浏览器里完成，
内容口吻按大学课程走（实验课、平时成绩、矩阵与数据结构），不做儿童化闯关。

## ✨ 功能特性

### 学习
- **六个阶段完整路线**：Lv.0 零基础 → Lv.1 入门 → Lv.2 初阶（数组/字符串/函数）→
  Lv.3 中等（结构体/STL/递归排序）→ Lv.4 进阶（指针/面向对象/算法技巧）→ Lv.5 实战（综合项目）
- **36 节课时 + 63 道练习题**：独立编程、填空、纠错三种题型，每课配与主题对应的「C++ 速查」
- **学习路线页**：章节进度、下一课推荐、学习打卡日历与连续天数
- **⌘K 全局搜索**：课时、练习题、知识点一键直达

### 编程与判题
- **Monaco 编辑器**（VS Code 同款内核）：语法高亮、拖入 `.cpp` 文件直接载入
- **在线运行与判题**：独立 judge worker，`g++ -std=c++17 -O2` 编译，多测试用例判定
- **中文判题反馈**：✅ 全部测试通过（AC）/ ❌ 答案错误（WA）/ 编译错误 / 运行超时，一眼看懂
- **判题通过自动完成课时**并奖励经验，无需手动标记

### 成长系统
- **100 级等级体系**：每 100 XP 升一级，9900 XP 满级
- **个人中心**：等级进度、学习统计、完整的经验值获取记录（流水可查）
- **打卡与连续学习**：手动打卡或完成课时自动打卡

### AI 私人教师
- 课堂内嵌对话：自由提问，或一键「给点提示 / 分析报错 / 点评代码」
- 自动结合当前课时、题目、学生代码与运行结果作答，启发式教学、不直接给答案
- **管理员在后台配置模型服务**（OpenAI 兼容接口）：URL、模型、API Key 只存服务器，
  页面只显示掩码；带测试连接与每用户限流

### 管理后台
- 课程 / 章节 / 课时 / 题目管理，拖拽排序，JSON 批量导入题目
- **激活码注册**：一个激活码对应一个账号，管理员生成、备注、复制、删除
- 用户管理（可删除学生账号，级联清理学习数据）
- 全站登录可见，注册需激活码，适合班级/社团内部使用

## 🏗️ 技术架构

```
┌─────────────┐     ┌─────────────┐     ┌──────────────┐
│  web (Vue3) │ ──▶ │ api (NestJS)│ ──▶ │  PostgreSQL  │
│ Monaco 编辑器│     │  REST + JWT │     │ 课程/进度/流水│
└─────────────┘     └──────┬──────┘     └──────▲───────┘
                           │ 提交入队            │ 写回判定
                    ┌──────▼───────────────────┴───────┐
                    │ judge-worker（独立容器）           │
                    │ g++ 编译运行 · 资源限制 · 进程组回收│
                    └──────────────────────────────────┘
```

| 模块 | 技术 |
|---|---|
| 前端 `apps/web` | Vue 3 · TypeScript · Element Plus · Pinia · Monaco Editor |
| 后端 `apps/api` | NestJS · PostgreSQL（raw SQL）· JWT / bcrypt |
| 判题 `apps/judge-worker` | Node.js · g++ C++17 · 数据库队列轮询 |
| 课程内容 `content/` | JSON 种子（6 课程 / 18 章 / 36 课 / 63 题），启动时填充入库 |
| 部署 | Docker Compose 四容器：web / api / judge-worker / postgres |

## 🚀 快速开始

前置条件：Docker 与 Docker Compose。

```bash
git clone https://github.com/CaptBot/cpp-learning-platform.git
cd cpp-learning-platform
cp .env.example .env
# 编辑 .env：至少改掉 POSTGRES_PASSWORD、JWT_SECRET，并设置 ADMIN_PASSWORD
docker compose up -d --build
```

启动后访问 `http://<服务器IP>:8080`（端口可用 `WEB_PORT` 修改），
用 `.env` 中 `ADMIN_PASSWORD` 对应的管理员账号 `admin@cpp.local` 登录。

> 首次启动会自动建表并填充课程种子；已有数据不会被覆盖（fill-only seed），
> 管理员在后台改过的内容在重启后保持不变。

### 启用 AI 私人教师（可选）

登录管理员账号 → 管理后台 →「AI 私人教师配置」：填入 OpenAI 兼容服务的
API URL（`https://<provider>/v1` 或完整 `…/v1/chat/completions` 均可）、模型名与 API Key，
打开启用开关，点「测试连接」确认后保存即可。配置只保存在服务器数据库中，不进入代码仓库。

### 本地开发（无 Docker）

```bash
# 需要本地 PostgreSQL 并设置 DATABASE_URL
cd apps/api && npm install && npm run build && npm start   # API :3000
cd ../judge-worker && npm install && npm run build && npm start
cd ../web && npm install && npm run dev                    # 前端 :5173，/api 代理到 :3000
```

验证判题逻辑：

```bash
cd apps/judge-worker && npm run test:local
# 预期：hello AC、wrong-answer WA、compile-error CE、timeout TLE
```

## 📝 如何添加题目

三种方式任选，效果相同；推荐日常用后台表单，批量用 JSON 导入。

### 方式一：管理后台逐题添加（推荐日常使用）

1. 管理员登录 → 进入「管理后台」→「题目」区
2. 填写 **slug**（全站唯一，如 `p64-two-sum`）、标题、题型
   （独立编程 `code` / 填空 `fill` / 纠错 `fix`）、题面（支持 Markdown）、起始代码
3. 在表单的「测试用例」区填入用例：每组包含输入 `stdin` 与期望输出
   （至少 1 组、期望输出必填、输入可留空；建议 2–3 组并覆盖边界情况），
   点「+ 添加一组用例」可增加行数
4. 保存后题目列表每行有「用例」按钮，可随时查看、新增、删除该题的测试用例
5. 回到对应课时页，在练习下拉中确认新题出现，自己提交一遍参考解验证能 AC

### 方式二：JSON 批量导入（推荐一次加多道）

管理后台 →「批量导入题目」：把 JSON 文件拖入虚线框（或点击选择），
先看预览（可导入数量、slug 列表、错误明细），确认无误再点导入。
上限 200 道 / 2MB；**按 slug 新增或更新**，slug 已存在则更新该题，
未提供 `test_cases` 时保留原有测试用例。

JSON 格式（数组，或 `{ "problems": [...] }`）：

```json
[
  {
    "slug": "p64-two-sum",
    "title": "两数之和",
    "type": "code",
    "difficulty": 2,
    "lesson_slug": "lv2-array-basic",
    "statement_md": "读入两个整数，输出它们的和。\n\n输入：一行两个整数 a b\n\n输出：a+b\n\n示例：输入 `1 2`，输出 `3`",
    "starter_code": "#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    // TODO\n    return 0;\n}\n",
    "test_cases": [
      { "stdin": "1 2\n", "expected_stdout": "3" },
      { "stdin": "-5 5\n", "expected_stdout": "0" }
    ]
  }
]
```

字段说明：

| 字段 | 必填 | 说明 |
|---|---|---|
| `slug` | ✅ | 全站唯一标识，建议 `p编号-英文名`；导入更新也靠它匹配 |
| `title` | ✅ | 题目标题 |
| `type` | ✅ | `code` 独立编程 / `fill` 填空 / `fix` 纠错 |
| `difficulty` | | 1–5，默认 1 |
| `lesson_slug` | | 归属课时的 slug（见 `content/courses/*.json`）；填了才会出现在该课练习下拉中 |
| `statement_md` | | 题面，支持 Markdown；写清输入格式、输出格式与示例 |
| `starter_code` | | 学生打开题目时编辑器里的初始代码 |
| `test_cases` | | 数组，每组 `{stdin, expected_stdout}`；判题时逐组比对输出（忽略首尾空白） |

### 方式三：改种子文件（适合随代码一起维护题库）

编辑 `content/problems/problems.json`（格式同上），重启 API 后种子会把**新题**填充入库。
注意种子是 fill-only：已存在的题目不会被覆盖，改已有题请用方式一或二。

### 出题小贴士

- 题面务必写清输入/输出格式和至少一个示例，浮点输出注明保留几位小数
- 测试用例覆盖边界：最小输入、最大值、负数、并列/重复数据
- 导入前先用参考解在本地跑一遍全部用例，避免期望输出写错导致学生永远 WA

## ⚙️ 配置说明

全部配置通过 `.env` 注入（参考 `.env.example`），密钥不要提交到仓库：

| 变量 | 说明 |
|---|---|
| `POSTGRES_PASSWORD` / `DATABASE_URL` | 数据库凭据 |
| `JWT_SECRET` | 登录令牌签名密钥（必填，缺失时 API 拒绝启动） |
| `ADMIN_PASSWORD` | 首次启动创建管理员账号的密码 |
| `WEB_PORT` | Web 对外端口（默认 8080） |
| `LLM_ENABLED` / `LLM_API_URL` / `LLM_MODEL` / `LLM_API_KEY` | AI 教师环境变量兜底配置；推荐改用管理后台配置（优先级更高） |

## 🔒 安全说明

判题需要执行任意学生代码，已做多层防护：独立容器、`cap_drop: ALL`、只读根文件系统、
CPU/内存/时间限制、子进程环境变量白名单（学生代码读不到数据库与密钥）、超时整进程组回收。

但**普通 Docker 容器不是完整沙箱**。面向公网大规模开放前，建议将判题迁移到
gVisor / Firecracker / 独立虚拟机，并与存放密钥的服务隔离部署。

## 📁 目录结构

```
apps/
  web/            Vue 3 前端（首页 / 学习路线 / 课堂 / 个人中心 / 管理后台）
  api/            NestJS 后端（认证 / 课程 / 判题提交 / 进度 / AI / 后台）
  judge-worker/   独立判题进程
content/
  courses/        六个阶段课程 JSON（lv0–lv5）
  problems/       63 道练习题与测试用例
packages/shared/  共享 TypeScript 类型
infrastructure/   Dockerfile、nginx、数据库 schema
```

## 🗺️ 路线图

- [ ] 可视化实验室（数组/排序/递归过程动画）
- [ ] 学习分析（错题归因、知识点掌握度）
- [ ] 更强的判题沙箱（gVisor / go-judge）
- [ ] 多文件项目实战与代码评审

---

<div align="center">
<sub>从零开始，在浏览器里写出你的第一个 C++ 程序。</sub>
</div>
