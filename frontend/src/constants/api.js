import {getServerAddress} from '../services/settings.js';

// Backend address (FastAPI, see api_contract_and_roadmap.md §3).
export async function getApiBaseUrl() {
  const addr = await getServerAddress()
  const secure = !/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(addr)
  return `${secure ? 'https' : 'http'}://${addr}`
}

// true  -> read fake data from src/mocks (no backend needed)
// false -> call the real FastAPI server at API_BASE_URL
export const USE_MOCK = false

// How often to re-check GET /summary while the LLM is still processing.
export const POLL_INTERVAL_MS = 3000
