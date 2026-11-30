export type GenerationMode = 'model' | 'local-demo'
export type GenerationStage = 'idle' | 'analyzing' | 'building' | 'checking' | 'ready' | 'error'
export type PreviewDevice = 'desktop' | 'mobile'

export interface AgentPlan {
  appName: string
  summary: string
  features: string[]
  design: string
}

export interface GeneratedApp {
  id: string
  name: string
  prompt: string
  html: string
  mode: GenerationMode
  plan?: AgentPlan
  createdAt: string
  updatedAt: string
}

export interface GenerationResult {
  summary: string
  html: string
}

export interface ModelConfig {
  configured: boolean
  modelName: string | null
}

export interface StorageRequest {
  source: 'dayflow-app'
  type: 'storage-load' | 'storage-save'
  appId: string
  key: string
  requestId: string
  value?: unknown
}
