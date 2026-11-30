# DayFlow AI

一个轻量类 Atoms 应用生成原型。用户描述想要的个人助理，系统生成单文件 Web 应用，并在沙箱中直接运行。默认生成案例是 DayFlow：支持每日任务整理、子任务拆分、跟进提醒、真实统计与日报。

## 已实现

### Agent 应用生成

- 自然语言需求输入和示例需求。
- 服务端真实模型接入：需求分析 → 完整 HTML 生成 → 格式校验 → 沙箱加载。
- 无模型密钥时可使用明确标注的本地演示模式。
- 生成中、成功、失败、重试和预览运行错误状态。
- 基于当前代码继续修改需求；本地演示模式支持名称、主题色和布局密度。
- 桌面与手机预览、刷新预览。
- 独立 HTML 导出。

### DayFlow 个人助理

- 快速自然语言录入，识别常见日期、优先级和预计耗时，解析后可编辑。
- 任务新增、编辑、完成、删除和筛选。
- 任务拆分为可执行子任务，支持添加、勾选和重新拆分。
- 今日重点、逾期、即将到期、完成率和优先级信息。
- 应用内到期提醒、10 分钟后提醒和关闭提醒。
- 根据当前任务状态生成日报，支持复制。
- 生成代码、任务、子任务和日报的本地持久化。

## 技术方案

- React 18 + TypeScript + Vite
- Express 本地开发服务器
- 原生 fetch 调用 OpenAI 兼容 Chat Completions API
- iframe `srcDoc` + `sandbox="allow-scripts allow-forms"`
- IndexedDB 保存生成代码与应用业务数据
- `postMessage` 存储桥接，不为预览开放同源权限
- Vercel Functions 部署适配（`api/`）

### 生成流程

```text
POST /api/plan
  → 模型返回结构化需求 JSON

POST /api/generate
  → 模型返回完整单文件 HTML
  → 服务端检查结构、大小、外部脚本、JavaScript 语法和危险 DOM 操作
  → 不合格结果自动修复一次；游戏需求追加输入、计时器和重开约束
  → 前端注入 CSP 与存储桥接
  → iframe 加载并检查运行状态
  → 验证后保存生成结果
```

模型模式不执行终端命令、不安装 npm 依赖，也不生成任意全栈工程。本项目的 Build 指“生成单文件应用并检查运行”，不是完整 Atoms 云端工程构建。

### 数据与安全

- 模型密钥只在服务端读取，不进入浏览器、源码或导出 HTML。
- 预览 CSP 默认禁止应用发起网络连接。
- iframe 不使用 `allow-same-origin`。
- 存储桥接校验 iframe 来源、应用 ID、请求 ID、键名和数据大小。
- 预览数据写入 IndexedDB；导出的独立 HTML 改用 localStorage，存储被禁用时退化为当前页面会话内存，不阻断交互。
- 修改代码时保留同一个应用 ID，因此已有 DayFlow 任务不会因换皮而丢失。

## 本地运行

建议使用 Node.js 18.18+ 或 20 LTS。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:5173>。

未配置模型时自动使用本地演示模式，所有 DayFlow 核心功能均可体验。

## 启用真实模型

复制 `.env.example` 为 `.env`，在服务端配置：

```dotenv
MODEL_BASE_URL=https://api.openai.com/v1
MODEL_API_KEY=your-server-side-key
MODEL_NAME=gpt-4o-mini
```

`MODEL_BASE_URL` 可替换为其他 OpenAI 兼容服务地址。DeepSeek 当前推荐配置：

```dotenv
MODEL_BASE_URL=https://api.deepseek.com
MODEL_API_KEY=your-server-side-key
MODEL_NAME=deepseek-flash
```

DeepSeek 默认开启思考模式，可能把输出额度全部用于 `reasoning_content`，导致最终正文为空。本项目对 DeepSeek 默认设置 `MODEL_THINKING=disabled`，并将应用生成上限设为 24000 tokens；如确需思考模式，可显式改为 `enabled`，同时自行提高额度并观察响应。其他服务商不会收到该 DeepSeek 专用参数。

重新启动后，在首屏选择“AI 生成”。

```bash
npm run dev
```

不要把 `.env` 提交到 Git，也不要把密钥写入前端 `VITE_` 变量。

## 构建与检查

```bash
npm run lint
npm run build
npm start
```

`npm start` 使用生产静态文件和同一套 API 服务，默认仍访问 `http://127.0.0.1:5173`。

## 部署到 Vercel

项目包含 `api/config.js`、`api/plan.js` 和 `api/generate.js`，可由 Vercel 作为 Functions 部署。

1. 将仓库导入 Vercel。
2. 使用默认 Vite 构建：`npm run build`，输出目录 `dist`。
3. 在 Vercel 项目环境变量中配置 `MODEL_BASE_URL`、`MODEL_API_KEY` 和 `MODEL_NAME`；不配置也可使用本地演示模式。
4. 部署后用无痕窗口验证公开链接。

## 验证结果

已使用真实 Chrome + Playwright 完成以下端到端场景：

- 本地生成并渲染 DayFlow。
- 快速解析、创建任务和拆分四个子任务。
- 勾选子任务、设置提醒、触发到期提醒并稍后处理。
- 根据真实任务状态生成日报。
- 刷新后恢复生成代码和任务数据。
- 修改主题色与密度后保留任务。
- 切换手机预览并检查 390px 布局。
- 下载 HTML 后直接通过 `file://` 打开并运行。
- 生成并验收 2048：方向键真实改变棋盘、重开恢复两个方块、触摸滑动有效。
- 生成并验收贪吃蛇：开始按钮可点击、画布真实移动、暂停冻结、继续与重开再次移动。
- 2048 与贪吃蛇的独立 HTML 均在 localStorage 被禁用时完成相同交互验证，无浏览器运行错误。
- TypeScript、ESLint 和生产构建通过。

真实模型模式已使用 DeepSeek `deepseek-flash` 验证：能够生成完整应用、创建任务并在刷新后恢复数据。DeepSeek 空响应问题已定位并修复；诊断日志仅记录结束原因、token 用量和字段名，不记录密钥或完整生成内容。

## 关键取舍与限制

- **单文件应用**：优先保证生成、预览、持久化和导出稳定，不复刻完整云端 Coding Agent。
- **本地数据**：无需注册，但数据默认只在当前浏览器；清理站点数据会丢失，不支持跨设备同步。
- **导出数据**：导出包含当前代码与配置，不迁移预览中的业务数据；独立文件会使用自己的 localStorage 命名空间。
- **提醒范围**：页面打开时提供真实应用内提醒；关闭浏览器后的可靠推送需要 Service Worker 与服务端定时任务，本轮未实现。
- **本地演示**：使用完整内置模板，不冒充通用 AI 生成。模型生成结果仍需人工验收，不能保证每次业务逻辑都正确。
- **无完整版本管理**：只保留最后可用应用，不包含多项目、Restore、Remix、Diff 和多人协作。

## 后续优先级

1. 在浏览器沙箱中自动执行更多关键路径，并根据真实运行错误触发模型修复。
2. 增加项目备份导入及导出时可选迁移业务数据。
3. 使用 Service Worker 与服务端任务增强提醒。
4. 在隔离云沙箱中支持多文件工程、依赖安装和真实构建。
5. 增加可选云端同步与分享能力。

## 目录

```text
api/                       Vercel Functions
server/agent.mjs           模型调用、需求分析、HTML 校验
server.mjs                 本地开发与生产服务
src/components/            生成页、工作区、沙箱预览
src/lib/                   IndexedDB、预览注入、导出工具
src/templates/dayflow.ts   本地模式与受控外观修改
public/templates/          完整 DayFlow 单文件应用
```
