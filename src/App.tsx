import { useCallback, useEffect, useState } from 'react'
import './App.css'
import { SetupScreen } from './components/SetupScreen'
import { Workspace } from './components/Workspace'
import { loadGeneratedApp, saveGeneratedApp } from './lib/db'
import { createId } from './lib/id'
import { validateGeneratedHtml } from './lib/preview'
import { generateLocalDayFlow } from './templates/dayflow'
import type { AgentPlan, GeneratedApp, GenerationMode, GenerationResult, GenerationStage, ModelConfig } from './types'

const DEFAULT_PROMPT = '生成一个个人助理，每日整理待办、自动拆分任务、跟进提醒并汇总日报'
const DEFAULT_PLAN: AgentPlan = {
  appName: 'DayFlow',
  summary: '帮助个人整理任务、跟进进展并汇总每一天',
  features: ['任务整理', '子任务拆分', '跟进提醒', '今日统计', '日报汇总'],
  design: '浅色、清晰、响应式',
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error || `请求失败（${response.status}）`)
  return payload as T
}

function App() {
  const [app, setApp] = useState<GeneratedApp | null>(null)
  const [isHome, setIsHome] = useState(false)
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT)
  const [mode, setMode] = useState<GenerationMode>('local-demo')
  const [stage, setStage] = useState<GenerationStage>('idle')
  const [error, setError] = useState('')
  const [initializing, setInitializing] = useState(true)
  const [modelConfig, setModelConfig] = useState<ModelConfig>({ configured: false, modelName: null })

  useEffect(() => {
    let active = true
    Promise.allSettled([
      loadGeneratedApp(),
      fetch('/api/config').then((response) => response.json() as Promise<ModelConfig>),
    ]).then(([appResult, configResult]) => {
      if (!active) return
      const config = configResult.status === 'fulfilled' ? configResult.value : { configured: false, modelName: null }
      setModelConfig(config)
      if (appResult.status === 'fulfilled' && appResult.value) {
        setApp(appResult.value)
        setPrompt(appResult.value.prompt)
        setMode(appResult.value.mode)
        setStage('ready')
      } else {
        setMode(config.configured ? 'model' : 'local-demo')
        if (appResult.status === 'rejected') setError('本地工作区读取失败，请检查浏览器存储权限')
      }
      setInitializing(false)
    })
    return () => { active = false }
  }, [])

  const handlePreviewLoaded = useCallback(() => {
    if (stage !== 'checking' || !app) return
    const current = app
    saveGeneratedApp(current).then(() => {
      setStage('ready')
      setError('')
    }).catch(() => {
      setStage('ready')
      setError('应用已生成，但无法写入本地存储；请检查浏览器存储权限')
    })
  }, [app, stage])

  const generate = async () => {
    if (prompt.trim().length < 6 || ['analyzing', 'building', 'checking'].includes(stage)) return
    setError('')
    setStage('analyzing')
    try {
      let plan = DEFAULT_PLAN
      let result: GenerationResult
      if (mode === 'model') {
        plan = await postJson<AgentPlan>('/api/plan', { prompt: prompt.trim() })
        setStage('building')
        result = await postJson<GenerationResult>('/api/generate', { prompt: prompt.trim(), plan })
      } else {
        result = await generateLocalDayFlow(prompt.trim())
        setStage('building')
      }
      validateGeneratedHtml(result)
      const now = new Date().toISOString()
      setApp({
        id: createId('app'),
        name: plan.appName,
        prompt: prompt.trim(),
        html: result.html,
        mode,
        plan,
        createdAt: now,
        updatedAt: now,
      })
      setIsHome(false)
      setStage('checking')
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : '生成失败，请重试')
      setStage('error')
    }
  }

  const refine = async (instruction: string): Promise<boolean> => {
    if (!app) return false
    setError('')
    setStage('building')
    try {
      const result = app.mode === 'local-demo'
        ? await generateLocalDayFlow(app.prompt, app.html, instruction)
        : await postJson<GenerationResult>('/api/generate', {
            prompt: app.prompt,
            plan: app.plan,
            currentHtml: app.html,
            instruction,
          })
      validateGeneratedHtml(result)
      setApp({ ...app, html: result.html, updatedAt: new Date().toISOString() })
      setStage('checking')
      return true
    } catch (refinementError) {
      setError(refinementError instanceof Error ? refinementError.message : '修改失败，请重试')
      setStage('error')
      return false
    }
  }

  if (initializing) {
    return <div className="app-loading"><span className="loading-mark" /><strong>DayFlow AI</strong><span>正在恢复你的工作区…</span></div>
  }

  if (!app || isHome) {
    return <SetupScreen
      prompt={prompt}
      mode={mode}
      stage={stage}
      error={error}
      modelConfig={modelConfig}
      savedAppName={app?.name}
      onResume={app ? () => { setIsHome(false); setStage('ready'); setError('') } : undefined}
      onPromptChange={setPrompt}
      onModeChange={(value) => { setMode(value); setError('') }}
      onGenerate={generate}
    />
  }

  return <Workspace
    app={app}
    stage={stage}
    error={error}
    onLoaded={handlePreviewLoaded}
    onRefine={refine}
    onBackHome={() => { setIsHome(true); setStage('ready'); setError('') }}
  />
}

export default App
