import { AgentError, createPlan } from '../server/agent.mjs'

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' })
  try {
    return response.status(200).json(await createPlan(request.body?.prompt))
  } catch (error) {
    return response.status(error instanceof AgentError ? error.status : 500).json({ error: error.message || '需求分析失败' })
  }
}
