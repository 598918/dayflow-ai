import 'dotenv/config'
import express from 'express'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AgentError, createPlan, generateApplication, getModelConfig } from './server/agent.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const isProduction = process.argv.includes('--production')
const app = express()

app.use(express.json({ limit: '5mb' }))
app.get('/api/config', (_request, response) => response.json(getModelConfig()))
app.post('/api/plan', async (request, response) => {
  try {
    response.json(await createPlan(request.body?.prompt))
  } catch (error) {
    response.status(error instanceof AgentError ? error.status : 500).json({ error: error.message || '需求分析失败' })
  }
})
app.post('/api/generate', async (request, response) => {
  try {
    response.json(await generateApplication(request.body || {}))
  } catch (error) {
    response.status(error instanceof AgentError ? error.status : 500).json({ error: error.message || '应用生成失败' })
  }
})

if (isProduction) {
  const dist = resolve(root, 'dist')
  app.use(express.static(dist))
  app.get('*', (_request, response) => response.sendFile(resolve(dist, 'index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
}

const port = Number(process.env.PORT || 5173)
app.listen(port, '127.0.0.1', () => {
  console.log(`DayFlow AI running at http://127.0.0.1:${port}`)
  console.log(getModelConfig().configured ? 'Model mode is configured' : 'Model mode is not configured; local demo is available')
})
