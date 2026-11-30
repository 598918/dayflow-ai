import { Script } from 'node:vm'

const DEFAULT_BASE_URL = 'https://api.openai.com/v1'

export class AgentError extends Error {
  constructor(message, status = 500) {
    super(message)
    this.status = status
  }
}

export function getModelConfig() {
  return {
    configured: Boolean(process.env.MODEL_API_KEY && process.env.MODEL_NAME),
    modelName: process.env.MODEL_API_KEY ? process.env.MODEL_NAME || null : null,
  }
}

function getEndpoint() {
  const base = (process.env.MODEL_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '')
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
}

async function callModel(messages, maxTokens) {
  if (!getModelConfig().configured) {
    throw new AgentError('服务端尚未配置模型，请使用本地演示模式', 503)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 90_000)
  try {
    const response = await fetch(getEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.MODEL_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.MODEL_NAME,
        messages,
        temperature: 0.25,
        max_tokens: maxTokens,
        ...(getEndpoint().includes('api.deepseek.com') ? {
          thinking: { type: process.env.MODEL_THINKING === 'enabled' ? 'enabled' : 'disabled' },
        } : {}),
      }),
      signal: controller.signal,
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      const providerMessage = payload?.error?.message
      throw new AgentError(providerMessage || `模型服务返回 ${response.status}`, 502)
    }
    const choice = payload?.choices?.[0]
    const message = choice?.message
    const content = message?.content
    if (typeof content !== 'string' || !content.trim()) {
      console.error('[dayflow] Empty model content', JSON.stringify({
        model: process.env.MODEL_NAME,
        finishReason: choice?.finish_reason,
        completionTokens: payload?.usage?.completion_tokens,
        reasoningTokens: payload?.usage?.completion_tokens_details?.reasoning_tokens,
        hasReasoningContent: Boolean(message?.reasoning_content),
        messageKeys: message ? Object.keys(message) : [],
      }))
      const reason = choice?.finish_reason === 'length' ? '：输出达到 token 上限，正文尚未生成' : ''
      throw new AgentError(`模型返回了空内容${reason}`, 502)
    }
    if (choice?.finish_reason === 'length') {
      throw new AgentError('模型输出被 token 上限截断，请重试或缩小需求', 502)
    }
    return content
  } catch (error) {
    if (error instanceof AgentError) throw error
    if (error?.name === 'AbortError') throw new AgentError('模型请求超时，请重试', 504)
    throw new AgentError('无法连接模型服务，请检查网络与服务配置', 502)
  } finally {
    clearTimeout(timeout)
  }
}

function extractJson(content) {
  const cleaned = content.replace(/```json|```/gi, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1))
      } catch {
        throw new AgentError('需求分析结果格式无效，请重试', 502)
      }
    }
    throw new AgentError('需求分析结果不是有效 JSON', 502)
  }
}

function validatePrompt(prompt) {
  if (typeof prompt !== 'string' || prompt.trim().length < 6) {
    throw new AgentError('请至少用 6 个字符描述你想生成的应用', 400)
  }
  if (prompt.length > 4_000) throw new AgentError('需求描述不能超过 4000 个字符', 400)
  return prompt.trim()
}

export async function createPlan(input) {
  const prompt = validatePrompt(input)
  const content = await callModel([
    {
      role: 'system',
      content: '你是 Web 应用需求分析器。把用户需求压缩为可执行规格。只返回 JSON，不要 Markdown。格式：{"appName":"不超过24字符","summary":"一句话产品说明","features":["4到7项具体功能"],"design":"布局、色彩与移动端要求"}。不要添加用户未要求的登录、支付或后端能力。',
    },
    { role: 'user', content: prompt },
  ], 1_200)
  const value = extractJson(content)
  return {
    appName: String(value.appName || 'DayFlow').slice(0, 24),
    summary: String(value.summary || prompt).slice(0, 180),
    features: Array.isArray(value.features) ? value.features.slice(0, 8).map(String) : [],
    design: String(value.design || '浅色、清晰、响应式').slice(0, 300),
  }
}

function extractHtml(content) {
  let value = content.trim()
  if (value.startsWith('{')) {
    try {
      const parsed = JSON.parse(value)
      if (typeof parsed.html === 'string') value = parsed.html
    } catch {
      // The HTML extractor below also handles truncated prose around the artifact.
    }
  }
  const fenced = value.match(/```(?:html)?\s*([\s\S]*?)```/i)
  if (fenced) value = fenced[1].trim()
  const doctype = value.toLowerCase().indexOf('<!doctype')
  const htmlTag = value.toLowerCase().indexOf('<html')
  const start = doctype >= 0 ? doctype : htmlTag
  const end = value.toLowerCase().lastIndexOf('</html>')
  if (start >= 0 && end > start) value = value.slice(start, end + 7)
  return value
}

export function validateHtml(html) {
  if (html.length < 1_000) throw new AgentError('模型没有返回完整应用代码', 502)
  if (html.length > 500_000) throw new AgentError('生成应用超过 500 KB，请缩小需求后重试', 502)
  if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html) || !/<script[\s>]/i.test(html)) {
    throw new AgentError('生成结果缺少必要的 HTML 或交互脚本', 502)
  }
  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) throw new AgentError('生成结果包含不允许的外部脚本', 502)
  if (/<script\b[^>]*\btype\s*=\s*["']?module\b/i.test(html) || /\bimport\s*\(|\bimportScripts\s*\(/.test(html)) {
    throw new AgentError('生成结果包含沙箱无法加载的模块或动态脚本', 502)
  }
  if (/\bdocument\s*\.\s*(?:write|open)\s*\(|document\s*\.\s*(?:body|documentElement)\s*\.\s*innerHTML\s*(?:=|\+=)/.test(html)) {
    throw new AgentError('生成结果包含可能清空页面的危险 DOM 操作', 502)
  }
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  for (const [, attributes, code] of scripts) {
    const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]
    if (type && !['text/javascript', 'application/javascript'].includes(type.toLowerCase())) continue
    try {
      new Script(code)
    } catch (error) {
      throw new AgentError(`生成脚本存在语法错误：${error.message.split('\n')[0]}`, 502)
    }
  }
  return html
}

function isGameRequest(prompt, plan) {
  return /2048|贪吃蛇|扫雷|俄罗斯方块|flappy|snake|游戏|\bgame\b/i.test(`${prompt} ${plan?.appName || ''} ${plan?.summary || ''}`)
}

function getGameRequirements(prompt, plan) {
  if (!isGameRequest(prompt, plan)) return ''
  return `
交互游戏附加要求：
- 首屏直接可玩。初始化只执行一次；重新开始只重置状态并重新渲染，不能重复绑定事件、重复启动计时器或重建整个 document。
- 将状态更新、渲染、输入监听分开；每次操作后继续使用有效的 DOM 引用。禁止使用 document.write、document.open，禁止替换 body 或 documentElement 的 innerHTML。
- 脚本放在 body 末尾或通过 DOMContentLoaded 初始化。所有按钮必须有真实事件处理，游戏结束后仍能重开。
- 键盘同时支持方向键和 WASD，阻止游戏按键的默认滚动；移动端使用 Pointer Events 或完整触摸事件实现滑动，并设置 touch-action。
- 滑动监听优先直接绑定到 canvas 或棋盘表面，不能绑定在包含按钮的覆盖层容器上；如果从容器监听，必须先忽略 button、input、select、textarea、a 等交互控件的事件，且不能对这些控件调用 setPointerCapture，避免开始、暂停和重开按钮失效。
- 开始、暂停、胜利和结束覆盖层必须位于 canvas 与棋盘之上：使用明确的 position 和 z-index，显示时 pointer-events:auto，隐藏时 pointer-events:none。覆盖层按钮设置 flex:none，不能被拉伸，不能被 canvas 或其他元素遮挡，必须能通过真实鼠标点击触发。
- 计时游戏只保留一个 requestAnimationFrame 或 interval；重开、暂停和恢复前先清理旧循环，限制异常大的时间步长，避免多个循环叠加。
- 2048 必须保证每次移动每个方块最多合并一次，仅在棋盘实际变化后生成新方块，重开后恰好两个初始方块。
- 贪吃蛇必须阻止直接反向，使用输入队列避免快速按键导致非法转向，并正确处理暂停、撞墙、咬自身和重开。
- appStorage 读取、解析和保存必须各自容错；存储失败只能丢失持久化，不能阻断移动、渲染、暂停或重开。
- 返回前自检初始化、连续方向输入、快速交替输入、暂停恢复、游戏结束和重新开始，不得留下未定义函数或失效引用。`
}

export async function generateApplication({ prompt, plan, currentHtml, instruction }) {
  const cleanPrompt = validatePrompt(prompt)
  const safePlan = plan || await createPlan(cleanPrompt)
  const isRefinement = typeof currentHtml === 'string' && currentHtml.length > 0
  const userRequest = isRefinement
    ? `原始需求：${cleanPrompt}\n\n本次修改：${String(instruction || '').slice(0, 2_000)}\n\n当前完整 HTML：\n${currentHtml}`
    : `用户需求：${cleanPrompt}\n\n应用规格：${JSON.stringify(safePlan)}`
  const messages = [
    {
      role: 'system',
      content: `你是资深产品工程师，负责生成真实可用的单文件 Web 应用。只返回完整 HTML，不要 Markdown，不要解释。
技术要求：
- 从 <!doctype html> 开始，到 </html> 结束，CSS 和 JavaScript 全部内联。
- 不使用外部脚本、模块导入、动态脚本、框架、npm、构建工具或后端；不使用外部图片占位服务。
- 使用语义化 HTML、响应式 CSS、清晰的空态/加载/错误反馈，所有按钮必须有效。
- 所有动态文本必须转义，避免把用户输入直接拼入 innerHTML。
- 使用内联 SVG 图标，不使用 emoji 作为功能图标。
- 页面语言默认为中文，视觉专业、克制，浅色背景，主色 #4F46E5。
数据接口：宿主会在首个业务脚本前注入 window.appStorage。
- const value = await window.appStorage.load('workspace', fallbackValue)
- await window.appStorage.save('workspace', value)
- 初始化时加载数据，每次变更后保存；不要直接访问 localStorage 或父页面。
- 存储不可用或数据格式异常时必须使用安全默认值，不能导致白屏或中断交互。
- 如果只生成个人助理，必须完整实现任务增删改、子任务、筛选、提醒、统计和基于真实状态的日报。
修改已有应用时，保留未要求改变的功能与数据协议，只修改用户指定部分。${getGameRequirements(`${cleanPrompt} ${String(instruction || '')}`, safePlan)}`,
    },
    { role: 'user', content: userRequest },
  ]
  const content = await callModel(messages, 24_000)
  let html
  try {
    html = validateHtml(extractHtml(content))
  } catch (error) {
    if (!(error instanceof AgentError)) throw error
    const repaired = await callModel([
      ...messages,
      { role: 'assistant', content },
      { role: 'user', content: `上次结果未通过运行前检查：${error.message}\n请修复这个问题，并自检所有交互。只返回修复后的完整 HTML，不要解释。` },
    ], 24_000)
    html = validateHtml(extractHtml(repaired))
  }
  return {
    summary: isRefinement ? '已根据新需求更新应用' : `已生成 ${safePlan.appName}`,
    html,
  }
}
