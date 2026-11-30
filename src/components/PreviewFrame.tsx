import { useEffect, useMemo, useRef } from 'react'
import { loadAppData, saveAppData } from '../lib/db'
import { preparePreviewHtml } from '../lib/preview'
import type { GeneratedApp, PreviewDevice } from '../types'

interface PreviewFrameProps {
  app: GeneratedApp
  device: PreviewDevice
  refreshKey: number
  onLoaded: () => void
  onRuntimeError: (message: string) => void
  onDataSaved: () => void
}

export function PreviewFrame({ app, device, refreshKey, onLoaded, onRuntimeError, onDataSaved }: PreviewFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const srcDoc = useMemo(() => preparePreviewHtml(app.html, app.id), [app.html, app.id])

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const data = event.data as { source: string; type: string; appId: string; key: string; requestId: string; value?: unknown; message?: string }
      if (!data || data.source !== 'dayflow-app' || data.appId !== app.id) return
      if (data.type === 'app-error') {
        onRuntimeError(data.message || '应用发生未知错误')
        return
      }
      if (!['storage-load', 'storage-save'].includes(data.type)) return
      const respond = (success: boolean, value?: unknown, error?: string) => {
        iframeRef.current?.contentWindow?.postMessage({
          source: 'dayflow-host',
          appId: app.id,
          requestId: data.requestId,
          success,
          value,
          error,
        }, '*')
      }
      if (data.key !== 'workspace' || typeof data.requestId !== 'string') {
        respond(false, undefined, 'Invalid storage request')
        return
      }
      try {
        if (data.type === 'storage-load') {
          const value = await loadAppData(app.id, data.key)
          respond(true, value)
        } else {
          await saveAppData(app.id, data.key, data.value)
          respond(true, data.value)
          onDataSaved()
        }
      } catch (error) {
        respond(false, undefined, error instanceof Error ? error.message : 'Storage failed')
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [app.id, onDataSaved, onRuntimeError])

  return (
    <div className={`preview-stage ${device === 'mobile' ? 'is-mobile' : ''}`}>
      <div className="preview-device">
        <iframe
          key={refreshKey}
          ref={iframeRef}
          className="app-frame"
          srcDoc={srcDoc}
          title={`${app.name} 应用预览`}
          sandbox="allow-scripts allow-forms"
          onLoad={(event) => {
            event.currentTarget.focus()
            onLoaded()
          }}
        />
      </div>
    </div>
  )
}
