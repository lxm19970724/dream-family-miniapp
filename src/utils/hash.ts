/** FNV-1a 32 位哈希：按 UID 稳定派生头像配色（同一 UID 永远一致） */
export function hashUid(uid: string): number {
  let hash = 2166136261
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}
