<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  getTrainingBests,
  TRAINING_MODES,
  TRAINING_RECORDS_CHANGED,
  trainingGroupLabel,
  trainingMetric,
  trainingStorageKey,
} from './records'
import type { TrainingBest, TrainingMode, TrainingOwner } from './records'

const props = defineProps<{ owner: TrainingOwner }>()
const records = ref<TrainingBest[]>([])
const selected = reactive<Partial<Record<TrainingMode, string>>>({})

function refreshRecords() {
  records.value = getTrainingBests(props.owner)
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === trainingStorageKey(props.owner)) refreshRecords()
}

watch(() => props.owner, refreshRecords, { immediate: true })
onMounted(() => {
  window.addEventListener('storage', onStorage)
  window.addEventListener(TRAINING_RECORDS_CHANGED, refreshRecords)
})
onUnmounted(() => {
  window.removeEventListener('storage', onStorage)
  window.removeEventListener(TRAINING_RECORDS_CHANGED, refreshRecords)
})

const modes = computed(() =>
  TRAINING_MODES.map((mode) => {
    const groups = records.value
      .filter((record) => record.session.config.mode === mode.id)
      .sort((a, b) => Date.parse(b.lastPlayedAt) - Date.parse(a.lastPlayedAt))
    return {
      ...mode,
      groups,
      best: groups.find((group) => group.key === selected[mode.id]) || groups[0],
    }
  }),
)
function value(record: TrainingBest): string {
  const metric = trainingMetric(record.session)!
  return record.session.config.mode === 'tracking'
    ? metric.toFixed(1)
    : Math.round(metric).toLocaleString('zh-CN')
}
const date = (record: TrainingBest) =>
  new Date(record.session.completedAt).toLocaleDateString('zh-CN')
</script>
<template>
  <section class="panel training-bests" aria-labelledby="bests-heading">
    <div class="records-heading">
      <h2 id="bests-heading">训练最高战绩</h2>
      <span class="record-source">仅此浏览器</span>
    </div>
    <p class="records-note">
      统计当前账号在此浏览器完成的训练。各参数组独立比较，反应测试取最低平均用时。训练中改过参数的回合不计入最佳成绩。
    </p>
    <div class="best-grid">
      <article v-for="mode in modes" :key="mode.id" class="best-card" :data-mode="mode.id">
        <div class="best-mode">
          <span>{{ mode.english }}</span>
          <h3>{{ mode.name }}</h3>
        </div>
        <div class="best-value">
          <strong>{{ mode.best ? value(mode.best) : '—' }}</strong
          ><span v-if="mode.best">{{ mode.unit }}</span>
        </div>
        <p class="metric-label">
          {{ mode.best ? mode.direction : '完成训练后显示' }}
        </p>
        <template v-if="mode.best">
          <label v-if="mode.groups.length > 1" class="group-selector">
            <span class="visually-hidden">{{ mode.name }}成绩参数</span>
            <select
              :aria-label="`${mode.name}成绩参数`"
              :value="mode.best.key"
              @change="selected[mode.id] = ($event.target as HTMLSelectElement).value"
            >
              <option v-for="group in mode.groups" :key="group.key" :value="group.key">
                {{ trainingGroupLabel(group.session.config) }}
              </option>
            </select>
          </label>
          <p v-else class="group-description">{{ trainingGroupLabel(mode.best.session.config) }}</p>
          <div class="best-footer">
            <span>本组 {{ mode.best.attempts }} 轮</span
            ><time :datetime="mode.best.session.completedAt">{{ date(mode.best) }}</time>
          </div>
        </template>
      </article>
    </div>
    <div class="records-bottom">
      <RouterLink to="/training" class="text-link"
        >前往训练场 <span aria-hidden="true">→</span></RouterLink
      >
    </div>
  </section>
</template>
<style scoped>
.training-bests {
  padding: 28px;
  margin-bottom: 26px;
}
.records-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.record-source {
  color: var(--green);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 5px 8px;
  font-size: 11px;
}
.records-note {
  color: var(--muted);
  font-size: 12px;
  margin: 16px 0 22px;
}
.best-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.best-card {
  min-width: 0;
  padding: 21px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--overview-best-bg, #151719);
}
.best-mode > span {
  color: var(--muted);
  font-size: 9px;
  letter-spacing: 1.8px;
}
.best-mode h3 {
  font-size: 14px;
  margin-top: 6px;
}
.best-value {
  display: flex;
  align-items: baseline;
  gap: 7px;
  margin-top: 22px;
}
.best-value strong {
  font-size: 35px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--orange);
}
.best-value > span {
  font-size: 12px;
  color: var(--muted);
}
.metric-label {
  font-size: 11px;
  color: var(--muted);
}
.group-description {
  min-height: 35px;
  margin-top: 18px;
  color: var(--muted);
  font-size: 10px;
}
.group-selector {
  display: block;
  margin-top: 18px;
}
.group-selector select {
  min-width: 0;
  font-size: 10px;
  padding: 8px;
}
.best-footer {
  border-top: 1px solid var(--line);
  padding-top: 12px;
  margin-top: 14px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--muted);
  font-size: 10px;
}
.records-bottom {
  margin-top: 22px;
  font-size: 11px;
}
@media (min-width: 1320px) {
  .best-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
  .best-card {
    padding: 16px;
  }
}
@media (max-width: 1100px) {
  .best-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .training-bests {
    padding: 20px;
  }
  .best-grid {
    grid-template-columns: 1fr;
  }
}
</style>
