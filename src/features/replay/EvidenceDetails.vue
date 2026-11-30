<script setup lang="ts">
import type { ReplayEvent } from './contracts'
import { eventSentence } from './review-presentation'

defineProps<{ ids: string[]; byId: Map<string, ReplayEvent>; expanded?: boolean }>()
</script>

<template>
  <details v-if="ids.length" :open="expanded" class="evidence-details">
    <summary>查看证据 · {{ ids.join('、') }}</summary>
    <ul>
      <li v-for="id in ids" :key="id">
        <code>{{ id }}</code>
        <template v-for="event in [byId.get(id)]" :key="id">
          <span v-if="event"
            >第 {{ event.round_num ?? '未知' }} 回合 · tick {{ event.tick }} ·
            {{ eventSentence(event) }}</span
          >
          <span v-else>当前报告未载入这条事件明细</span>
        </template>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.evidence-details {
  margin-block: 0.65rem;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
}
ul {
  padding-inline-start: 1.3rem;
}
li {
  margin-block: 0.5rem;
}
code {
  margin-inline-end: 0.5rem;
}
</style>
