/**
 * 请求封装：Vite 代理 /api → http://127.0.0.1:8081（见 vite.config.ts）。
 * 自动注入 JWT、解包后端统一响应体 { code, data, message }，code=0 直接返回 data。
 */
import { getToken, clearToken } from './token'

export const API_EVENT = {
  UNAUTHORIZED: 'family:unauthorized',
  FORBIDDEN: 'family:forbidden',
  /** 后端地区强制守卫（4282）：账号未录满省/市/县，业务接口被拦 */
  REGION_REQUIRED: 'family:region-required',
} as const

export class ApiError extends Error {
  readonly code: number
  readonly status: number

  constructor(message: string, code: number, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

export interface BackendResponse<T> {
  code: number
  data: T
  message: string
}

function networkMessage(status: number): string {
  if (status === 0) return '无法连接服务器，请确认后端服务已启动（8081）'
  if (status >= 500) return '服务器内部错误，请稍后重试'
  return `请求失败（${status}）`
}

/** 业务入口：返回已解包的 data */
export async function request<T = unknown>(url: string, options: {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  data?: unknown
  params?: Record<string, string | number | boolean | undefined>
} = {}): Promise<T> {
  const { method = 'GET', data, params } = options
  let fullUrl = `/api${url}`
  if (params) {
    const search = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') search.append(key, String(value))
    })
    const query = search.toString()
    if (query) fullUrl += `?${query}`
  }

  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (data instanceof FormData) {
    body = data
  } else if (data !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(data)
  }

  let response: Response
  try {
    response = await fetch(fullUrl, { method, headers, body })
  } catch {
    throw new ApiError('无法连接服务器，请确认后端服务已启动（8081）', 0, 0)
  }

  let payload: BackendResponse<T> | null = null
  try {
    payload = await response.json() as BackendResponse<T>
  } catch {
    // 非 JSON 响应（静态资源等）
  }

  const code = payload?.code ?? response.status
  const message = payload?.message || networkMessage(response.status)

  if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && code !== 0)) {
    if (code === 401 || response.status === 401) {
      clearToken()
      window.dispatchEvent(new CustomEvent(API_EVENT.UNAUTHORIZED))
    } else if (code === 4282) {
      // 地区强制录入：优先识别业务码，避免被通用 403 分支掩盖真正原因
      window.dispatchEvent(new CustomEvent(API_EVENT.REGION_REQUIRED, { detail: message }))
    } else if (code === 403 || response.status === 403) {
      window.dispatchEvent(new CustomEvent(API_EVENT.FORBIDDEN, { detail: message }))
    }
    throw new ApiError(message, code, response.status)
  }

  // 非统一响应体原样返回；统一响应体返回 data
  if (!payload || typeof payload !== 'object' || !('code' in payload)) {
    return payload as T
  }
  return payload.data
}
