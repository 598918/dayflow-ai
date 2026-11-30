import { ArrowLeft, Bot, Check, ChevronRight, Database, Download, LoaderCircle, Monitor, Pencil, RefreshCw, Smartphone, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { downloadHtml, prepareExportHtml } from '../lib/preview'
import { safeFilename } from '../lib/id'
import type { GeneratedApp, GenerationStage, PreviewDevice } from '../types'
import { Logo } from './Logo'
import { PreviewFrame } from './PreviewFrame'

interface WorkspaceProps {
  app: GeneratedApp
  stage: GenerationStage
  error: string
  onLoaded: () => void
  onRefine: (instruction: string) => Promise<boolean>
  onBackHome: () => void
}

export function Workspace({ app, stage, error, onLoaded, onRefine, onBackHome }: WorkspaceProps) {
  const [device, setDevice] = useState<PreviewDevice>('desktop')
  const [refreshKey, setRefreshKey] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [instruction, setInstruction] = useState('')
  const [runtimeError, setRuntimeError] = useState('')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const refining = ['analyzing', 'building'].includes(stage)

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2400)
  }
  const exportApp = () => {
    downloadHtml(prepareExportHtml(app.html, app.id), `${safeFilename(app.name)}.html`)
    notify('HTML 已导出，可直接在浏览器中打开')
  }
  const submitRefinement = async () => {
    if (instruction.trim().length < 2) return
    const success = await onRefine(instruction.trim())
    if (success) {
      setInstruction('')
      setDrawerOpen(false)
      notify('应用已更新，任务数据保持不变')
    }
  }

  return (
    <div className="workspace-page">
      <header className="workspace-header">
        <div className="workspace-brand">
          <button className="home-link" onClick={onBackHome} title="返回首页"><ArrowLeft size={16} /><span>首页</span></button>
          <Logo />
          <span className="header-divider" />
          <div className="app-identity"><strong>{app.name}</strong><span className={`mode-badge ${app.mode}`}>{app.mode === 'model' ? <Bot size={12} /> : <Database size={12} />}{app.mode === 'model' ? 'AI 生成' : '本地演示'}</span></div>
        </div>
        <div className="workspace-actions">
          <span className="workspace-saved"><Check size={13} />{savedAt ? `数据已保存 ${savedAt}` : '应用已保存'}</span>
          <button className="button secondary" onClick={() => setDrawerOpen(true)} disabled={refining}><Pencil size={15} /><span>修改需求</span></button>
          <button className="button primary" onClick={exportApp}><Download size={15} /><span>导出 HTML</span></button>
        </div>
      </header>
      <div className="preview-toolbar">
        <div className="preview-title"><Monitor size={15} /><strong>应用预览</strong><span>可真实交互</span></div>
        <div className="preview-controls">
          <div className="device-switch">
            <button className={device === 'desktop' ? 'active' : ''} onClick={() => setDevice('desktop')} title="桌面预览"><Monitor size={15} /><span>桌面</span></button>
            <button className={device === 'mobile' ? 'active' : ''} onClick={() => setDevice('mobile')} title="手机预览"><Smartphone size={15} /><span>手机</span></button>
          </div>
          <button className="icon-button" onClick={() => { setRuntimeError(''); setRefreshKey((value) => value + 1) }} title="刷新预览"><RefreshCw size={15} /></button>
        </div>
      </div>
      {(error || runtimeError) && <div className="runtime-banner" role="alert"><strong>需要处理</strong><span>{error || runtimeError}</span><button onClick={() => setRuntimeError('')} aria-label="关闭错误"><X size={15} /></button></div>}
      <div className="workspace-preview">
        <PreviewFrame
          app={app}
          device={device}
          refreshKey={refreshKey}
          onLoaded={() => { setRuntimeError(''); onLoaded() }}
          onRuntimeError={setRuntimeError}
          onDataSaved={() => setSavedAt(new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date()))}
        />
        {refining && <div className="refining-overlay"><LoaderCircle className="spin" size={24} /><strong>正在更新应用</strong><span>当前可用版本会在新结果验证后保留</span></div>}
        {stage === 'checking' && <div className="checking-badge"><LoaderCircle className="spin" size={14} />正在加载并检查预览</div>}
      </div>
      <footer className="workspace-footer"><span><Sparkles size={13} />由 Agent 生成代码，由你决定下一步</span><span>数据仅保存在当前浏览器</span></footer>
      {drawerOpen && <div className="drawer-backdrop" onClick={() => !refining && setDrawerOpen(false)} />}
      <aside className={`refine-drawer ${drawerOpen ? 'open' : ''}`} aria-hidden={!drawerOpen}>
        <div className="drawer-header"><div><span className="eyebrow-small">ITERATE YOUR APP</span><h2>修改这个应用</h2></div><button className="icon-button" onClick={() => setDrawerOpen(false)} disabled={refining}><X size={18} /></button></div>
        <div className="drawer-content">
          <div className="original-prompt"><span>原始需求</span><p>{app.prompt}</p></div>
          <label className="instruction-label" htmlFor="refine-input">这次想改变什么？</label>
          <textarea id="refine-input" rows={6} maxLength={2000} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="例如：改成绿色主题，使用更紧凑的任务列表" />
          <div className="refine-suggestions">
            <span>快速建议</span>
            {['改成绿色主题', '使用紧凑布局', '改名为 FocusDay'].map((suggestion) => <button key={suggestion} onClick={() => setInstruction(suggestion)}>{suggestion}<ChevronRight size={13} /></button>)}
          </div>
          <div className="drawer-note"><Database size={16} /><p>更新代码不会清空 DayFlow 中已保存的任务。{app.mode === 'local-demo' ? '本地演示模式支持修改名称、主题色和布局密度。' : 'AI 模式会基于当前完整代码继续修改。'}</p></div>
        </div>
        <div className="drawer-footer"><button className="button secondary" onClick={() => setDrawerOpen(false)} disabled={refining}>取消</button><button className="button primary" onClick={submitRefinement} disabled={refining || instruction.trim().length < 2}>{refining ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />}生成新版本</button></div>
      </aside>
      {toast && <div className="app-toast" role="status">{toast}</div>}
    </div>
  )
}
