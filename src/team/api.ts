import { reactive } from 'vue'
export const teamUrl = import.meta.env.VITE_DELIVERY_URL
type Member = { workspace: string; user: string; role: 'editor' | 'publisher' | 'viewer' }
export const team = reactive({
  actor: null as Member | null,
  token: '',
  id: '',
  revision: 0,
  name: '未命名大屏',
  bindings: {} as Record<string, any>,
  saved: '',
  pending: '',
  live: '',
})
export async function api(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
  token = team.token,
) {
  const res = await fetch(teamUrl + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json()
  if (!res.ok) {
    const error = typeof data.detail === 'string' ? data.detail : data.detail?.message
    throw Object.assign(new Error(error || '请求失败，请检查版本或数据'), { status: res.status })
  }
  return data
}
export function detach() {
  Object.assign(team, {
    id: '',
    revision: 0,
    name: '未命名大屏',
    bindings: {},
    saved: '',
    pending: '',
    live: '',
  })
}
