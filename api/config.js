import { getModelConfig } from '../server/agent.mjs'

export default function handler(_request, response) {
  response.status(200).json(getModelConfig())
}
