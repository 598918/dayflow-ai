import type { GenerationResult } from '../types'

type Accent = 'indigo' | 'teal' | 'blue' | 'violet' | 'amber' | 'rose'

interface DayFlowConfig {
  name: string
  accent: Accent
  density: 'comfortable' | 'compact'
}

function readConfig(html: string): DayFlowConfig | null {
  const match = html.match(/const CONFIG = (\{[\s\S]*?\});/)
  if (!match) return null
  try {
    return JSON.parse(match[1]) as DayFlowConfig
  } catch {
    return null
  }
}

function applyPrompt(config: DayFlowConfig, prompt: string): DayFlowConfig {
  const next = { ...config }
  const name = prompt.match(/(?:命名为|名为|叫做|叫)\s*[「“"']?([\w\u4e00-\u9fa5-]{2,20})/)
  if (name) next.name = name[1]
  if (/绿色|青绿色| teal/i.test(prompt)) next.accent = 'teal'
  else if (/蓝色| blue/i.test(prompt)) next.accent = 'blue'
  else if (/紫色| violet|purple/i.test(prompt)) next.accent = 'violet'
  else if (/橙色|琥珀|amber|orange/i.test(prompt)) next.accent = 'amber'
  else if (/红色|玫瑰|rose|red/i.test(prompt)) next.accent = 'rose'
  else if (/靛蓝|indigo/i.test(prompt)) next.accent = 'indigo'
  if (/紧凑|compact/i.test(prompt)) next.density = 'compact'
  if (/宽松|舒适|comfortable/i.test(prompt)) next.density = 'comfortable'
  return next
}

export async function generateLocalDayFlow(prompt: string, currentHtml?: string, instruction?: string): Promise<GenerationResult> {
  const response = await fetch('/templates/dayflow.html')
  if (!response.ok) throw new Error('无法加载内置 DayFlow 模板')
  const template = await response.text()
  const existing = currentHtml ? readConfig(currentHtml) : null
  const base = existing || { name: 'DayFlow', accent: 'indigo' as const, density: 'comfortable' as const }
  const config = applyPrompt(base, instruction || prompt)
  if (instruction && JSON.stringify(config) === JSON.stringify(base)) {
    throw new Error('本地演示模式支持修改名称、主题色和布局密度；完整功能修改请使用 AI 生成模式')
  }
  const html = template.replace('/*__DAYFLOW_CONFIG__*/', () => JSON.stringify(config))
  return {
    summary: instruction ? '已更新 DayFlow 的外观配置' : '已使用内置模板生成完整 DayFlow 个人助理',
    html,
  }
}
