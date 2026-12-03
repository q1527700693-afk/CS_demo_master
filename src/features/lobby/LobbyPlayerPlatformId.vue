<script setup lang="ts">
import { ref, watch } from 'vue'
import { getPublicProfile } from '@/features/profile/api'
import type { LobbyPlatformIdentity } from './platforms'

const props = defineProps<{ playerId: number; identity: LobbyPlatformIdentity }>()
const emit = defineEmits<{ copy: [value: string, label: string] }>()
const value = ref<string | null>(null)
const loading = ref(false)
const failed = ref(false)

watch(
  () => [props.playerId, props.identity.field] as const,
  async ([playerId, field], _, onCleanup) => {
    const request = new AbortController()
    onCleanup(() => request.abort())
    value.value = null
    failed.value = false
    loading.value = true
    try {
      const profile = await getPublicProfile(String(playerId), request.signal)
      if (!request.signal.aborted) value.value = profile[field]
    } catch {
      if (!request.signal.aborted) failed.value = true
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="platform-id muted small-text">
    <span v-if="loading">正在读取{{ identity.label }}…</span>
    <span v-else-if="failed">暂时无法读取{{ identity.label }}</span>
    <template v-else-if="value">
      <span
        >{{ identity.label }} <code>{{ value }}</code></span
      >
      <button class="text-link" type="button" @click="emit('copy', value, identity.label)">
        复制{{ identity.label }}
      </button>
    </template>
    <span v-else>未填写{{ identity.label }}</span>
  </div>
</template>

<style scoped>
.platform-id {
  display: flex;
  gap: 6px 12px;
  flex-wrap: wrap;
  align-items: baseline;
  overflow-wrap: anywhere;
}
.platform-id code {
  color: var(--orange);
  user-select: all;
}
</style>
