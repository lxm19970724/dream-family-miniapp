/** 成员资料服务：地区树来自后端，补录走 /api/me/region，头像走 /api/me/avatar */
import type { RegionNode } from '@/types'
import { request } from '@/api/http'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { refreshData } from './refresh'

export interface ProfileResult { ok: boolean; message: string }
export interface AvatarResult { avatar: string; message: string }

/** 级联选项：地区树由登录后的数据加载写入 store */
export function citiesOf(province: string): RegionNode[] {
  return useDemo().regionTree.find((node) => node.name === province)?.children ?? []
}

export function districtsOf(province: string, city: string): RegionNode[] {
  return citiesOf(province).find((node) => node.name === city)?.children ?? []
}

/** 保存当前登录人地区；省/市/区必填，regionCode 由后端按名称解析 */
export async function updateMyRegion(_memberId: string, province: string, city: string, district: string): Promise<ProfileResult> {
  if (!can('my-profile', useSession())) return { ok: false, message: '当前角色无权修改资料' }
  if (!province || !city || !district) return { ok: false, message: '请选择完整的省 / 市 / 区县' }
  try {
    const result = await request<{ ok: boolean; message?: string }>('/me/region', {
      method: 'PUT',
      data: { province, city, district },
    })
    await refreshData()
    return { ok: result.ok, message: result.message || '地区资料已保存' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '保存失败' }
  }
}

/** 设置头像：'' 恢复默认；preset:N 选内置预设；上传接口返回的路径 */
export async function updateMyAvatar(avatar: string): Promise<AvatarResult> {
  if (!can('my-profile', useSession())) throw new Error('当前角色无权修改头像')
  const result = await request<{ ok: boolean; avatar: string }>('/me/avatar', {
    method: 'PUT',
    data: { avatar },
  })
  await refreshData()
  return { avatar: result.avatar, message: '头像已更新' }
}

/** 上传头像文件，后端落盘并写入成员档案（jpg/png/gif/webp，≤2MB） */
export async function uploadMyAvatar(file: File): Promise<AvatarResult> {
  if (!can('my-profile', useSession())) throw new Error('当前角色无权修改头像')
  const form = new FormData()
  form.append('file', file)
  const result = await request<{ ok: boolean; avatar: string }>('/me/avatar/upload', {
    method: 'POST',
    data: form,
  })
  await refreshData()
  return { avatar: result.avatar, message: '头像已上传' }
}
