/** 写操作成功后统一刷新业务数据 */
import { loadAllData } from '@/api/data'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

export async function refreshData(): Promise<void> {
  await loadAllData(useDemo(), useSession().role)
}
