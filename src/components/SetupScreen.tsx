import { ArrowRight, ArrowUp, Check, Code2, Database, Download, LoaderCircle, Monitor, ShieldCheck, Sparkles } from 'lucide-react'
import type { FormEvent } from 'react'
import type { GenerationMode, GenerationStage, ModelConfig } from '../types'
import { Logo } from './Logo'

interface SetupScreenProps {
  prompt: string
  mode: GenerationMode
  stage: GenerationStage
  error: string
  modelConfig: ModelConfig
  savedAppName?: string
  onResume?: () => void
  onPromptChange: (value: string) => void
  onModeChange: (value: GenerationMode) => void
  onGenerate: () => void
}

const EXAMPLES = [
  '生成一个个人助理，每日整理待办、自动拆分任务、跟进提醒并汇总日报',
  '生成一个完整可玩的 2048 游戏，支持方向键和 WASD、滑动操作、计分、最高分、重新开始、游戏结束和胜利提示',
  '生成一个完整可玩的贪吃蛇游戏，支持方向键和 WASD、滑动操作、计分、暂停、重新开始、加速和游戏结束提示',
]

const STEPS = [
  { id: 'analyzing', label: '分析需求', note: '提取功能、数据与视觉要求', icon: Sparkles },
  { id: 'building', label: '生成应用', note: '编写 HTML、样式与交互逻辑', icon: Code2 },
  { id: 'checking', label: '加载预览', note: '校验代码并运行真实应用', icon: Monitor },
]

export function SetupScreen({ prompt, mode, stage, error, modelConfig, savedAppName, onResume, onPromptChange, onModeChange, onGenerate }: SetupScreenProps) {
  const generating = ['analyzing', 'building', 'checking'].includes(stage)
  const currentStep = Math.max(0, STEPS.findIndex((step) => step.id === stage))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onGenerate()
  }

  return (
    <div className="setup-page">
      <header className="setup-header">
        <Logo />
        <div className="setup-header-actions">
          <div className="setup-header-note"><ShieldCheck size={15} />本地数据存储 · 无需注册</div>
          {savedAppName && <button className="resume-button" onClick={onResume}>继续 {savedAppName}<ArrowRight size={14} /></button>}
        </div>
      </header>
      <main className="setup-main">
        <section className="setup-intro">
          <div className="intro-badge"><Sparkles size={14} />AGENT-POWERED APP BUILDER</div>
          <h1>把一个想法，变成<br /><span>今天就能用的应用。</span></h1>
          <p>描述你想要的游戏或应用。Agent 负责生成代码，<br className="desktop-break" />你专注于创意、交互与体验。</p>
        </section>
        <section className="generator-card">
          {generating ? (
            <div className="generation-progress" aria-live="polite">
              <div className="progress-symbol"><LoaderCircle className="spin" size={26} /></div>
              <h2>正在生成你的应用</h2>
              <p>这不是静态演示，代码完成后会立即在页面中运行。</p>
              <div className="progress-steps">
                {STEPS.map((step, index) => {
                  const Icon = step.icon
                  const done = index < currentStep
                  const active = index === currentStep
                  return (
                    <div className={`progress-step ${done ? 'done' : ''} ${active ? 'active' : ''}`} key={step.id}>
                      <span className="step-icon">{done ? <Check size={18} /> : active ? <LoaderCircle className="spin" size={18} /> : <Icon size={18} />}</span>
                      <div><strong>{step.label}</strong><span>{step.note}</span></div>
                      {index < STEPS.length - 1 && <i className="step-line" />}
                    </div>
                  )
                })}
              </div>
              <span className="progress-mode">{mode === 'model' ? `正在调用 ${modelConfig.modelName || 'AI 模型'}` : '正在使用内置 DayFlow 模板'}</span>
            </div>
          ) : (
            <form onSubmit={submit}>
              <div className="generator-label"><span>你想创建什么？</span><span>{prompt.length} / 2000</span></div>
              <textarea
                value={prompt}
                onChange={(event) => onPromptChange(event.target.value)}
                maxLength={2000}
                rows={5}
                aria-label="应用需求"
                placeholder="例如：生成一个支持方向键、滑动操作、计分和重新开始的 2048 游戏"
              />
              <div className="generator-options">
                <div className="mode-switch" aria-label="生成模式">
                  <button type="button" className={mode === 'local-demo' ? 'active' : ''} onClick={() => onModeChange('local-demo')}><Database size={14} />本地演示</button>
                  <button type="button" className={mode === 'model' ? 'active' : ''} onClick={() => onModeChange('model')} disabled={!modelConfig.configured} title={modelConfig.configured ? '使用服务端 AI 模型' : '服务端未配置模型'}><Sparkles size={14} />AI 生成</button>
                </div>
                <button className="generate-button" type="submit" disabled={prompt.trim().length < 6}>
                  生成我的应用<ArrowUp size={17} />
                </button>
              </div>
              <div className="mode-description">
                {mode === 'model' && modelConfig.configured
                  ? `由服务端 ${modelConfig.modelName} 根据你的需求编写全新代码`
                  : '使用完整内置模板，体验任务、提醒、日报、持久化与导出；不冒充模型调用'}
              </div>
              {error && <div className="generation-error" role="alert">{error}</div>}
            </form>
          )}
        </section>
        <div className="example-prompts">
          <span>试试这些方向</span>
          <div>{EXAMPLES.map((example, index) => <button key={example} onClick={() => onPromptChange(example)} disabled={generating}>{['每日个人助理', '2048 游戏', '贪吃蛇游戏'][index]}</button>)}</div>
        </div>
        <section className="feature-strip" aria-label="产品能力">
          <div><Code2 size={18} /><span><strong>真实应用代码</strong><small>HTML、样式与交互逻辑</small></span></div>
          <div><Monitor size={18} /><span><strong>即时可视预览</strong><small>生成后直接操作使用</small></span></div>
          <div><Database size={18} /><span><strong>数据持续保存</strong><small>刷新也不会丢失进展</small></span></div>
          <div><Download size={18} /><span><strong>独立 HTML 导出</strong><small>脱离平台也能运行</small></span></div>
        </section>
      </main>
      <footer className="setup-footer">DayFlow AI · 轻量类 Atoms 应用生成原型</footer>
    </div>
  )
}
