<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ReplayTable from '@/components/ReplayTable.vue'
import AsyncState from '@/components/AsyncState.vue'
import { useAuthStore } from '@/stores/auth'
import { listReplays } from '@/features/replay/api'
import { useUploadTask } from '@/features/replay/upload-task'
import TrainingBests from '@/features/training/TrainingBests.vue'
import { isDesktopRuntime } from '@/app/runtime'
import { initialReports } from '@/mocks/data'
import { featureFlags, mockModules } from '@/app/config'
import { errorMessage } from '@/api/http'
import type { Replay } from '@/types'
import { trackStartup } from '@/app/startup-tasks'
const auth = useAuthStore(),
  uploadTask = useUploadTask()
const desktop = isDesktopRuntime()
const warnings = ref<string[]>([])
let generation = 0
let refreshTimer: ReturnType<typeof setTimeout> | undefined
const items = ref<Replay[]>([])
const loading = ref(false)
const error = ref('')
const completed = computed(() => items.value.filter((x) => x.status === 'completed'))
const metrics = computed(() => [
  {
    label: '已复盘对局',
    value: completed.value.length,
    unit: '场',
    icon: 'replay',
  },
  {
    label: '覆盖地图',
    value: new Set(completed.value.map((r) => r.map)).size,
    unit: '张',
    icon: 'map',
  },
  {
    label: '处理中',
    value: items.value.filter((r) => r.status === 'analyzing' || r.status === 'queued').length,
    unit: '份',
    icon: 'clock',
  },
  {
    label: '待处理记录',
    value: items.value.filter((r) => r.status === 'failed' || r.status === 'uploaded').length,
    unit: '份',
    icon: 'replay',
  },
])
async function load() {
  const current = ++generation
  error.value = ''
  warnings.value = []
  if (!featureFlags.replay || !auth.user) {
    items.value = featureFlags.replay && mockModules.replay ? initialReports : []
    loading.value = false
    return
  }
  loading.value = true
  try {
    const result = await listReplays()
    if (current !== generation) return
    items.value = result.items
    warnings.value = result.warnings
    if (!result.items.length && result.warnings.length) error.value = result.warnings.join('；')
  } catch (e) {
    if (current === generation) error.value = errorMessage(e)
  } finally {
    if (current === generation) loading.value = false
  }
}
function refreshVisible() {
  if (document.visibilityState === 'hidden') return
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => void load(), 50)
}
onMounted(() => {
  trackStartup(load())
  window.addEventListener('focus', refreshVisible)
  window.addEventListener('replays:changed', refreshVisible)
  document.addEventListener('visibilitychange', refreshVisible)
})
onUnmounted(() => {
  generation++
  clearTimeout(refreshTimer)
  window.removeEventListener('focus', refreshVisible)
  window.removeEventListener('replays:changed', refreshVisible)
  document.removeEventListener('visibilitychange', refreshVisible)
})
watch(
  () => auth.user?.id,
  () => {
    items.value = []
    void load()
  },
)
watch(
  () => uploadTask.busy,
  (busy, previous) => {
    if (previous && !busy) void load()
  },
)
</script>
<template>
  <div class="overview-page">
    <header class="overview-heading">
      <h1>总览</h1>
    </header>

    <section
      v-if="featureFlags.replay || featureFlags.training || featureFlags.lobby"
      class="overview-actions"
      :class="{
        'with-replay': featureFlags.replay && (featureFlags.training || featureFlags.lobby),
      }"
      aria-label="常用功能"
    >
      <article v-if="featureFlags.replay" class="panel replay-action">
        <div class="overview-action-icon"><AppIcon name="replay" :size="23" /></div>
        <div>
          <h2>Demo 复盘</h2>
          <p>
            {{
              desktop
                ? '在本机解析比赛录像，按回合查看对局数据。'
                : '上传比赛录像，查看指定玩家的回合、经济和道具记录。'
            }}
          </p>
        </div>
        <RouterLink to="/replays/new" class="button primary">
          <AppIcon name="plus" :size="17" />新建复盘
        </RouterLink>
      </article>

      <div v-if="featureFlags.training || featureFlags.lobby" class="overview-shortcuts">
        <RouterLink v-if="featureFlags.training" to="/training" class="panel overview-shortcut">
          <span class="overview-action-icon"><AppIcon name="crosshair" :size="22" /></span>
          <span class="overview-shortcut-copy">
            <strong>瞄准训练</strong>
            <small>点射、反应测试、跟枪等五种练习</small>
          </span>
          <AppIcon name="arrow" :size="16" />
        </RouterLink>
        <RouterLink v-if="featureFlags.lobby" to="/lobbies" class="panel overview-shortcut">
          <span class="overview-action-icon squad"><AppIcon name="users" :size="22" /></span>
          <span class="overview-shortcut-copy">
            <strong>校园车队</strong>
            <small>查看招募或发布组队</small>
          </span>
          <AppIcon name="arrow" :size="16" />
        </RouterLink>
      </div>
    </section>

    <TrainingBests
      v-if="featureFlags.training && auth.user"
      :key="auth.user.id"
      :owner="auth.user"
    />

    <AsyncState
      v-if="featureFlags.replay && (auth.user || mockModules.replay)"
      :loading="loading"
      :error="error"
      @retry="load"
    >
      <section class="overview-replays" aria-labelledby="overview-replay-title">
        <h2 id="overview-replay-title">
          复盘统计 <span v-if="!auth.user && mockModules.replay" class="inline-hint">示例对局</span>
        </h2>
        <dl class="overview-metrics">
          <div v-for="metric in metrics" :key="metric.label" class="panel overview-metric">
            <dt><AppIcon :name="metric.icon" :size="16" />{{ metric.label }}</dt>
            <dd>
              {{ metric.value }}<small>{{ metric.unit }}</small>
            </dd>
          </div>
        </dl>
        <p v-for="warning in warnings" :key="warning" class="muted small-text" role="status">
          {{ warning }}
        </p>
      </section>
      <section class="panel recent-panel" aria-labelledby="recent-replay-title">
        <div class="panel-heading">
          <h2 id="recent-replay-title">最近复盘</h2>
          <div class="recent-actions">
            <button
              class="button secondary compact"
              :disabled="loading"
              aria-label="刷新最近复盘"
              @click="load"
            >
              刷新
            </button>
            <RouterLink to="/replays" class="text-link">
              全部对局 <AppIcon name="arrow" :size="16" />
            </RouterLink>
          </div>
        </div>
        <ReplayTable :items="items.slice(0, 3)" />
      </section>
    </AsyncState>
  </div>
</template>

<style scoped>
.overview-heading {
  margin-bottom: 22px;
}
.overview-heading h1 {
  line-height: 1.2;
  letter-spacing: -0.6px;
}
.overview-actions {
  display: grid;
  gap: 14px;
  margin-bottom: 26px;
}
.overview-actions.with-replay {
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
}
.replay-action {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 15px;
  padding: clamp(20px, 3vw, 34px);
  border-color: var(--overview-feature-line, #4b382a);
  background: var(--overview-feature-bg, #23201e);
}
.replay-action h2 {
  font-size: clamp(21px, 2.2vw, 29px);
}
.replay-action p {
  margin-top: 6px;
  color: var(--muted);
}
.overview-action-icon {
  display: grid;
  place-items: center;
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  border-radius: 9px;
  background: var(--overview-accent-tint, #342820);
  color: var(--orange);
}
.overview-action-icon.squad {
  background: var(--overview-green-tint, #26332e);
  color: var(--green);
}
.overview-shortcuts {
  display: grid;
  grid-auto-rows: 1fr;
  gap: 12px;
}
.overview-actions:not(.with-replay) .overview-shortcuts {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
}
.overview-shortcut {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 17px;
  color: var(--workspace-text, #e9ebed);
}
.overview-shortcut:hover {
  border-color: var(--orange);
}
.overview-shortcut:focus-visible {
  outline-offset: 2px;
}
.overview-shortcut-copy {
  flex: 1;
  min-width: 0;
}
.overview-shortcut-copy strong,
.overview-shortcut-copy small {
  display: block;
}
.overview-shortcut-copy small {
  margin-top: 5px;
  color: var(--muted);
  line-height: 1.5;
}
.overview-shortcut > svg {
  flex-shrink: 0;
  color: var(--muted);
}
.overview-replays {
  margin-bottom: 24px;
}
.overview-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0 0;
}
.overview-metric {
  padding: 15px 17px;
}
.overview-metric dt {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: 12px;
}
.overview-metric dd {
  margin: 8px 0 0;
  font-size: 25px;
  font-variant-numeric: tabular-nums;
}
.overview-metric dd small {
  margin-left: 5px;
  color: var(--muted);
}
.recent-actions {
  display: flex;
  align-items: center;
  gap: 13px;
}
@media (max-width: 800px) {
  .overview-actions.with-replay {
    grid-template-columns: 1fr;
  }
  .overview-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 440px) {
  .recent-actions {
    gap: 8px;
  }
}
</style>
