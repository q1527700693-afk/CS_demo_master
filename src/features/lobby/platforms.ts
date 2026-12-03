import type { UserProfile } from '@/types'

export type LobbyPlatform = 'official' | 'wanmei' | 'fiveE' | 'other'
export const LOBBY_DESCRIPTION_LIMIT = 300

export interface LobbyPlatformIdentity {
  field: keyof Pick<UserProfile, 'steam_id' | 'wanmei_id' | '5E_id'>
  label: string
}

interface LobbyPlatformInfo {
  label: string
  codeLabel: string
  joinHint: string
  identity?: LobbyPlatformIdentity
}

export const lobbyPlatforms: Record<LobbyPlatform, LobbyPlatformInfo> = {
  official: {
    label: '官方匹配',
    codeLabel: '官方组队码',
    joinHint: '请打开 CS2，使用组队码加入队长的房间。',
    identity: { field: 'steam_id', label: 'Steam ID' },
  },
  wanmei: {
    label: '完美世界',
    codeLabel: '完美组队码',
    joinHint: '请前往完美世界竞技平台，使用组队码加入队长的房间。',
    identity: { field: 'wanmei_id', label: '完美 ID' },
  },
  fiveE: {
    label: '5E',
    codeLabel: '5E 组队码',
    joinHint: '请前往 5E 对战平台，使用组队码加入队长的房间。',
    identity: { field: '5E_id', label: '5E ID' },
  },
  other: {
    label: '其他平台',
    codeLabel: '平台组队码',
    joinHint: '请按招募说明前往对应平台，使用组队码加入队长的房间。',
  },
}

function platformTag(platform: LobbyPlatformInfo) {
  return `【平台：${platform.label}】`
}

// The existing API persists descriptions; reserve the first line for the platform tag.
export function formatLobbyDescription(platform: LobbyPlatformInfo, notes: string) {
  const trimmed = notes.trim()
  return trimmed ? `${platformTag(platform)}\n${trimmed}` : platformTag(platform)
}

export function parseLobbyDescription(value: string | null) {
  const description = value ?? ''
  const [firstLine] = description.split(/\r?\n/, 1)
  const platform = Object.values(lobbyPlatforms).find((item) => platformTag(item) === firstLine)
  return {
    platform,
    notes: platform ? description.slice(firstLine.length).trimStart() : description,
  }
}
