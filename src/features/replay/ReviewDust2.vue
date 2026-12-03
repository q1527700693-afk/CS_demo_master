<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ApiError, errorMessage } from '@/api/http'
import { getCloudDust2Summary, getCloudTeams, isCloudAnalysis } from './cloud-api'
import type { CloudTeam, Dust2Summary, ReplayEvent } from './contracts'

const props = defineProps<{
  analysisId: string
  map: string
  targetPlayerId: string
  events: ReplayEvent[]
}>()
const emit = defineEmits<{ round: [round: number]; event: [event: ReplayEvent] }>()

const teams = ref<CloudTeam[]>([])
const selectedTeam = ref('')
const summary = ref<Dust2Summary | null>(null)
const loadingTeams = ref(false)
const loadingSummary = ref(false)
const teamsError = ref('')
const summaryError = ref('')
let teamsController: AbortController | undefined
let summaryController: AbortController | undefined

const supported = computed(() => props.map.toLowerCase() === 'de_dust2')
const cloud = computed(() => isCloudAnalysis(props.analysisId))
const profile = computed(() => summary.value?.scout_defense_profile || null)
const eventById = computed(() => new Map(props.events.map((event) => [event.event_id, event])))

function requestError(error: unknown) {
  if (error instanceof ApiError && error.status === 404)
    return '当前服务尚未开放这份报告的战术分析，请稍后重试。'
  if (error instanceof ApiError && error.status === 409) return '比赛数据仍在处理中，请稍后重试。'
  return errorMessage(error)
}

function evidence(id: string) {
  const event = eventById.value.get(id)
  if (event) emit('event', event)
}

function limitationText(value: string) {
  const translations: Record<string, string> = {
    'Weapon highlights are candidate signals, not a complete player rating.':
      '武器亮点是供回看的候选，不代表玩家综合水平。',
    'A kill in an eco round is not automatically a mistake by the opponent.':
      '经济局击杀不代表对手一定犯错。',
    'Weapon prices are approximate CS2 values.': '武器价格为近似值。',
    'weapon_transitions are sampled from snapshots; they are not proof of pickup/drop intent.':
      '武器变化来自快照采样，不能据此确定拾枪、丢枪或主动换枪。',
  }
  return translations[value] || value
}

function numberText(value: number | null | undefined, digits = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function percent(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—'
}

async function loadTeams() {
  teamsController?.abort()
  summaryController?.abort()
  const controller = new AbortController()
  teamsController = controller
  loadingSummary.value = false
  loadingTeams.value = false
  teamsError.value = ''
  summaryError.value = ''
  summary.value = null
  teams.value = []
  selectedTeam.value = ''
  if (!supported.value || !cloud.value) return
  loadingTeams.value = true
  try {
    const result = await getCloudTeams(props.analysisId, controller.signal)
    if (controller.signal.aborted) return
    teams.value = (result.teams || []).filter((team) => team.team_clan_name?.trim())
    selectedTeam.value =
      teams.value.find((team) => team.steamids.includes(props.targetPlayerId))?.team_clan_name ||
      teams.value[0]?.team_clan_name ||
      ''
  } catch (error) {
    if (!controller.signal.aborted) teamsError.value = requestError(error)
  } finally {
    if (!controller.signal.aborted) loadingTeams.value = false
  }
}

async function loadSummary() {
  summaryController?.abort()
  summary.value = null
  loadingSummary.value = false
  if (!selectedTeam.value || !supported.value || !cloud.value) return
  const controller = new AbortController()
  summaryController = controller
  summaryError.value = ''
  loadingSummary.value = true
  try {
    const value = await getCloudDust2Summary(
      props.analysisId,
      selectedTeam.value,
      { maxRounds: 10, scoutRounds: 6 },
      controller.signal,
    )
    if (!controller.signal.aborted) summary.value = value
  } catch (error) {
    if (!controller.signal.aborted) {
      summary.value = null
      summaryError.value = requestError(error)
    }
  } finally {
    if (!controller.signal.aborted) loadingSummary.value = false
  }
}

watch(selectedTeam, () => {
  if (selectedTeam.value) void loadSummary()
})

watch(() => [props.analysisId, props.map, props.targetPlayerId], loadTeams, { immediate: true })
onBeforeUnmount(() => {
  teamsController?.abort()
  summaryController?.abort()
})
</script>

<template>
  <section class="dust2-review review-panel">
    <header class="dust2-head">
      <div>
        <p class="dust2-kicker">DUST2 / TACTICAL READ</p>
        <h2>战术分析</h2>
        <p class="dust2-subtitle">
          根据前几回合的 CT 站位、回防结果和我方经济/出生位，给出接下来优先打点的候选。
        </p>
      </div>
      <span class="dust2-badge">规则引擎</span>
    </header>

    <div v-if="!supported" class="dust2-notice">
      <strong>目前只支持 Dust2</strong>
      <p>这张地图的战术知识库还没有接入。当前报告其他页面仍可正常查看。</p>
    </div>

    <div v-else-if="!cloud" class="dust2-notice">
      <strong>战术分析暂时只支持云端上传的 .dem</strong>
      <p>本地解析和 ZIP 报告暂未接入战术分析，仍可查看回合复盘、道具与 AI 教练。</p>
    </div>

    <template v-else>
      <div class="dust2-team-picker">
        <div>
          <label for="dust2-team">选择自家队伍</label>
          <p>分析视角以这支队伍为“我方”，另一支队伍作为对手。</p>
        </div>
        <select id="dust2-team" v-model="selectedTeam" :disabled="loadingTeams">
          <option v-if="!teams.length" value="">没有可选队伍</option>
          <option v-for="team in teams" :key="team.team_clan_name" :value="team.team_clan_name">
            {{ team.team_clan_name }} · {{ team.names.map((name) => name.trim()).join(' / ') }}
          </option>
        </select>
      </div>

      <p v-if="loadingTeams" class="dust2-status">正在读取队伍名单…</p>
      <div v-if="teamsError" class="dust2-alert" role="alert">
        {{ teamsError }}
        <button class="review-text-button" @click="loadTeams">重新读取队伍</button>
      </div>
      <p v-else-if="!loadingTeams && !teams.length" class="dust2-status">
        这份报告没有可识别的队伍名单，暂时无法生成战术建议。
      </p>
      <p v-if="loadingSummary" class="dust2-status">正在分析前几回合的 CT 防守习惯…</p>
      <div v-if="summaryError" class="dust2-alert" role="alert">
        {{ summaryError }}
        <button class="review-text-button" @click="loadSummary">重试分析</button>
      </div>

      <template v-if="summary && !loadingSummary">
        <section class="dust2-profile">
          <div class="dust2-section-head">
            <div>
              <p class="dust2-kicker">SCOUTING REPORT</p>
              <h3>对手防守画像</h3>
            </div>
            <span class="dust2-confidence" :class="`confidence-${profile?.confidence || 'low'}`">
              {{ profile?.confidence === 'medium' ? '中等置信度' : '低置信度' }}
            </span>
          </div>
          <p class="dust2-lede">
            {{ summary.own_team.team_clan_name || summary.own_team.label }} 视角 · 观察对手
            {{ profile?.rounds_observed || 0 }} 个 CT 回合
          </p>
          <div class="dust2-metrics">
            <div class="dust2-metric">
              <span>A 初始站位</span>
              <strong>{{ numberText(profile?.initial?.A) }} 人</strong>
            </div>
            <div class="dust2-metric">
              <span>B 初始站位</span>
              <strong>{{ numberText(profile?.initial?.B) }} 人</strong>
            </div>
            <div class="dust2-metric">
              <span>A 守住率</span>
              <strong>{{ percent(profile?.hold_rate?.A) }}</strong>
            </div>
            <div class="dust2-metric">
              <span>B 守住率</span>
              <strong>{{ percent(profile?.hold_rate?.B) }}</strong>
            </div>
            <div class="dust2-metric">
              <span>A 回防时间</span>
              <strong>{{ numberText(profile?.retake_seconds?.A) }} 秒</strong>
            </div>
            <div class="dust2-metric">
              <span>B 回防时间</span>
              <strong>{{ numberText(profile?.retake_seconds?.B) }} 秒</strong>
            </div>
            <div class="dust2-metric">
              <span>观察到转点</span>
              <strong>
                {{ profile?.rotation?.rotated_rounds ?? 0 }}/{{
                  profile?.rotation?.sampled_rounds ?? 0
                }}
                回合
              </strong>
            </div>
            <div class="dust2-metric">
              <span>转点速度</span>
              <strong>
                {{ profile?.rotation?.speed || '未观察' }}
                <small v-if="profile?.rotation?.average_seconds != null">
                  · {{ numberText(profile.rotation.average_seconds) }} 秒
                </small>
              </strong>
            </div>
            <div class="dust2-metric">
              <span>反向包点放空</span>
              <strong>{{ profile?.rotation?.abandoned_opposite_rounds ?? 0 }} 回合</strong>
            </div>
          </div>
          <div class="dust2-signals">
            <p v-for="signal in profile?.signals || []" :key="signal">{{ signal }}</p>
            <p v-if="profile?.weaknesses?.weaker_site">
              当前规则判断：<strong>{{ profile.weaknesses.weaker_site }} 点</strong>更容易被打开。
            </p>
            <p v-else-if="!profile?.rounds_observed">当前没有可用的防守样本，暂不判断薄弱点。</p>
            <p v-else>当前没有明显的单侧弱点，优先准备默认/假打。</p>
          </div>
        </section>

        <section class="dust2-recommendations">
          <div class="dust2-section-head">
            <div>
              <p class="dust2-kicker">ROUND PLAN</p>
              <h3>接下来优先打点</h3>
            </div>
            <span>{{ summary.round_recommendations.length }} 个 T 回合</span>
          </div>
          <p v-if="!summary.round_recommendations.length" class="dust2-status">
            当前没有可分析的 T 回合。
          </p>
          <div v-else class="dust2-round-list">
            <article
              v-for="recommendation in summary.round_recommendations"
              :key="recommendation.round_num"
              class="dust2-round-card"
            >
              <div class="dust2-round-top">
                <button
                  class="review-text-button dust2-round-number"
                  @click="emit('round', recommendation.round_num)"
                  :aria-label="`回看第 ${recommendation.round_num} 回合`"
                >
                  R{{ recommendation.round_num }} ↗
                </button>
                <strong>{{ recommendation.recommended_tactic_name }}</strong>
                <span class="dust2-round-site">{{ recommendation.primary_site }} 点</span>
                <span class="dust2-round-confidence">{{
                  recommendation.confidence === 'medium' ? '中等置信度' : '低置信度'
                }}</span>
              </div>
              <div class="dust2-round-body">
                <div class="dust2-score-box">
                  <span>A 倾向 {{ recommendation.site_scores.A }}</span>
                  <span>B 倾向 {{ recommendation.site_scores.B }}</span>
                </div>
                <ul>
                  <li v-for="reason in recommendation.reasons" :key="reason">{{ reason }}</li>
                </ul>
              </div>
              <div class="dust2-round-meta">
                <span v-if="recommendation.economy">
                  经济：{{
                    recommendation.economy.own.buy_label ||
                    recommendation.economy.own.buy_type ||
                    '未知'
                  }}
                  vs
                  {{
                    recommendation.economy.enemy.buy_label ||
                    recommendation.economy.enemy.buy_type ||
                    '未知'
                  }}
                </span>
                <span v-if="recommendation.spawn_labels?.length">
                  身位：{{ recommendation.spawn_labels.join('、') }}
                </span>
              </div>
              <div v-if="recommendation.risks.length" class="dust2-risks">
                <strong>风险</strong>
                <span v-for="risk in recommendation.risks" :key="risk">{{ risk }}</span>
              </div>
              <div v-if="recommendation.review" class="dust2-round-review">
                <p class="dust2-review-headline">
                  实际结果：
                  <strong :class="recommendation.review.outcome === 'win' ? 'win' : 'loss'">
                    {{ recommendation.review.outcome === 'win' ? '胜利' : '失败' }}
                  </strong>
                  <span>实际方向：{{ recommendation.review.actual_site || '未识别' }}</span>
                  <span>
                    建议执行：
                    {{
                      recommendation.review.followed_plan == null
                        ? '无法判断'
                        : recommendation.review.followed_plan
                          ? '是'
                          : '否'
                    }}
                  </span>
                </p>
                <div v-if="recommendation.review.credits.length" class="dust2-review-lines">
                  <strong>本回合亮点</strong>
                  <span v-for="item in recommendation.review.credits" :key="item">{{ item }}</span>
                </div>
                <div v-if="recommendation.review.causes.length" class="dust2-review-lines">
                  <strong>复盘原因</strong>
                  <span v-for="item in recommendation.review.causes" :key="item">{{ item }}</span>
                </div>
                <div
                  v-if="recommendation.review.suggestions.length"
                  class="dust2-review-lines suggestions"
                >
                  <strong>建议</strong>
                  <span v-for="item in recommendation.review.suggestions" :key="item">{{
                    item
                  }}</span>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section class="dust2-weapons">
          <div class="dust2-section-head">
            <div>
              <p class="dust2-kicker">ECONOMY / WEAPON VALUE</p>
              <h3>低成本高影响</h3>
            </div>
            <span>{{ summary.weapon_highlights?.length || 0 }} 条候选</span>
          </div>
          <p v-if="!summary.weapon_highlights?.length" class="dust2-status">
            本场没有提取到冷门武器或低经济高影响击杀。
          </p>
          <div v-else class="dust2-weapon-list">
            <article
              v-for="highlight in summary.weapon_highlights"
              :key="`${highlight.player_name}-${highlight.evidence_ids.join('-')}`"
              class="dust2-weapon-card"
            >
              <div class="dust2-weapon-head">
                <strong>{{ highlight.player_name.trim() }}</strong>
                <span>{{ highlight.weapon_label || '低成本 / 高影响' }}</span>
              </div>
              <div class="dust2-weapon-tags">
                <span v-for="weapon in highlight.weapons" :key="weapon.weapon">
                  {{ weapon.weapon_label }} {{ weapon.kills }} 杀
                  <template v-if="weapon.first_bloods"> · {{ weapon.first_bloods }} 首杀</template>
                </span>
              </div>
              <p>{{ highlight.reason }}</p>
              <div class="dust2-weapon-stats">
                <span>{{ highlight.kills }} 杀</span>
                <span v-if="highlight.first_bloods">{{ highlight.first_bloods }} 首杀</span>
                <span v-if="highlight.multi_kill_rounds"
                  >{{ highlight.multi_kill_rounds }} 个多杀回合</span
                >
                <span v-if="highlight.cost != null">约 ${{ highlight.cost }}</span>
              </div>
              <div class="dust2-evidence">
                <span>证据</span>
                <button
                  v-for="id in highlight.evidence_ids.slice(0, 6)"
                  :key="id"
                  class="review-text-button"
                  :disabled="!eventById.has(id)"
                  :title="eventById.has(id) ? '定位到回合地图' : '当前事件列表未提供此证据'"
                  @click="evidence(id)"
                >
                  {{ id }} ↗
                </button>
              </div>
            </article>
          </div>
          <div v-if="summary.player_weapon_impact?.length" class="dust2-impact-list">
            <h4>全场玩家武器影响</h4>
            <p class="dust2-status">仅衡量本场武器相关表现，不是综合评分或长期水平。</p>
            <div class="dust2-impact-grid">
              <article
                v-for="impact in summary.player_weapon_impact"
                :key="impact.name"
                class="dust2-impact-card"
              >
                <div>
                  <strong>{{ impact.name.trim() }}</strong>
                  <span>{{ impact.team_clan_name || '队伍未记录' }}</span>
                </div>
                <b>{{ impact.weapon_impact_score }}</b>
                <p>
                  {{ impact.kills }} 杀 · {{ impact.first_bloods }} 首杀 ·
                  {{ impact.economy_kills }} 经济局击杀
                </p>
              </article>
            </div>
          </div>
          <div v-if="summary.weapon_transitions?.length" class="dust2-transitions">
            <h4>采样到的武器变化</h4>
            <p class="dust2-status">
              来自玩家快照，不一定是主动拾取或换枪；只作为 AI 的上下文提示。
            </p>
            <div class="dust2-transition-list">
              <span
                v-for="transition in summary.weapon_transitions.slice(0, 10)"
                :key="`${transition.player_name}-${transition.round_num}-${transition.from_label}-${transition.to_label}`"
              >
                R{{ transition.round_num }} {{ transition.player_name.trim() }}：
                {{ transition.from_label }} → {{ transition.to_label }}
              </span>
            </div>
          </div>
          <ul class="dust2-limitations">
            <li v-for="item in summary.weapon_limitations || []" :key="item">
              {{ limitationText(item) }}
            </li>
          </ul>
        </section>

        <ul class="dust2-limitations dust2-global-limits">
          <li v-for="item in summary.limitations" :key="item">{{ limitationText(item) }}</li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
.dust2-review {
  padding: 24px;
  display: grid;
  gap: 18px;
}
.dust2-head,
.dust2-section-head,
.dust2-team-picker,
.dust2-round-top,
.dust2-weapon-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}
.dust2-kicker {
  margin: 0 0 6px;
  color: var(--accent, #ff9a55);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.dust2-head h2,
.dust2-section-head h3 {
  margin: 0;
}
.dust2-head h2 {
  font-size: 24px;
}
.dust2-section-head h3 {
  font-size: 19px;
}
.dust2-subtitle,
.dust2-team-picker p,
.dust2-lede {
  margin: 6px 0 0;
  color: var(--muted, #8d97a8);
  font-size: 13px;
  line-height: 1.6;
}
.dust2-badge,
.dust2-confidence {
  border: 1px solid var(--light-warm-line, rgba(255, 154, 85, 0.35));
  border-radius: 999px;
  padding: 5px 10px;
  color: var(--light-warm, #ffb27d);
  font-size: 11px;
  white-space: nowrap;
}
.dust2-confidence.confidence-medium {
  border-color: var(--light-green-line, rgba(106, 210, 157, 0.4));
  color: var(--light-green, #8de0b4);
}
.dust2-notice,
.dust2-profile,
.dust2-recommendations,
.dust2-weapons,
.dust2-team-picker {
  border: 1px solid var(--light-line, rgba(255, 255, 255, 0.1));
  border-radius: 14px;
  padding: 18px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.025));
}
.dust2-notice p {
  margin: 7px 0 0;
  color: var(--muted, #8d97a8);
  font-size: 13px;
}
.dust2-team-picker select {
  min-width: 280px;
  max-width: 55%;
}
.dust2-status {
  margin: 0;
  color: var(--muted, #8d97a8);
  font-size: 13px;
}
.dust2-alert {
  margin: 0;
  padding: 12px 14px;
  border: 1px solid var(--light-red-line, rgba(255, 100, 100, 0.4));
  border-radius: 10px;
  color: var(--light-red, #ffb0b0);
  background: var(--light-red-bg, rgba(255, 80, 80, 0.08));
}
.dust2-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
}
.dust2-metric {
  display: grid;
  gap: 5px;
  padding: 12px;
  border-radius: 10px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.04));
}
.dust2-metric span {
  color: var(--muted, #8d97a8);
  font-size: 11px;
}
.dust2-metric strong {
  font-size: 17px;
}
.dust2-signals {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--light-line, rgba(255, 255, 255, 0.08));
  color: var(--muted, #aab4c3);
  font-size: 13px;
  line-height: 1.8;
}
.dust2-signals p {
  margin: 0;
}
.dust2-round-list,
.dust2-weapon-list {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}
.dust2-round-card,
.dust2-weapon-card {
  border: 1px solid var(--light-line, rgba(255, 255, 255, 0.08));
  border-radius: 12px;
  padding: 14px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.025));
}
.dust2-round-number {
  color: var(--light-warm, #ffb27d);
  font-weight: 700;
}
.dust2-round-top {
  align-items: center;
  justify-content: flex-start;
  flex-wrap: wrap;
}
.dust2-round-site,
.dust2-round-confidence {
  border-radius: 999px;
  padding: 3px 8px;
  background: var(--light-warm-bg, rgba(255, 154, 85, 0.12));
  color: var(--light-warm, #ffc092);
  font-size: 11px;
}
.dust2-round-confidence {
  background: var(--light-subtle, rgba(255, 255, 255, 0.06));
  color: var(--muted, #aab4c3);
}
.dust2-round-body {
  display: flex;
  gap: 18px;
  margin-top: 12px;
}
.dust2-score-box {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  flex-shrink: 0;
  align-self: flex-start;
  color: var(--light-warm, #ffb27d);
  font-weight: 700;
}
.dust2-round-body ul {
  margin: 0;
  padding-left: 18px;
  color: var(--muted, #aab4c3);
  font-size: 13px;
  line-height: 1.7;
}
.dust2-risks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  color: var(--light-red, #ffb0b0);
  font-size: 12px;
}
.dust2-risks strong {
  color: var(--light-red, #ff8585);
}
.dust2-weapon-head {
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
}
.dust2-weapon-head strong {
  font-size: 15px;
}
.dust2-weapon-head span {
  color: var(--light-warm, #ffb27d);
  font-size: 12px;
}
.dust2-weapon-card p {
  margin: 8px 0;
  color: var(--muted, #aab4c3);
  font-size: 13px;
  line-height: 1.65;
}
.dust2-weapon-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--light-green, #8de0b4);
  font-size: 12px;
}
.dust2-evidence {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--muted, #8d97a8);
  font-size: 11px;
}
.dust2-evidence button {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.dust2-evidence button:disabled {
  cursor: default;
  opacity: 0.65;
}
.dust2-team-picker select {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dust2-weapon-head,
.dust2-round-top,
.dust2-impact-card div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dust2-evidence code {
  padding: 2px 5px;
  border-radius: 4px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.08));
}
.dust2-limitations {
  margin: 12px 0 0;
  padding-left: 18px;
  color: var(--muted, #8d97a8);
  font-size: 12px;
  line-height: 1.7;
}
.dust2-global-limits {
  border-top: 1px solid var(--light-line, rgba(255, 255, 255, 0.08));
  padding-top: 14px;
}
.dust2-impact-list,
.dust2-transitions {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--light-line, rgba(255, 255, 255, 0.08));
}
.dust2-impact-list h4,
.dust2-transitions h4 {
  margin: 0 0 10px;
  font-size: 14px;
}
.dust2-impact-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.dust2-impact-card {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.035));
}
.dust2-impact-card div {
  display: grid;
  gap: 3px;
}
.dust2-impact-card span,
.dust2-impact-card p {
  margin: 0;
  color: var(--muted, #8d97a8);
  font-size: 11px;
}
.dust2-impact-card > b {
  color: var(--light-warm, #ffb27d);
  font-size: 18px;
}
.dust2-impact-card p {
  grid-column: 1 / -1;
}
.dust2-transition-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dust2-transition-list span {
  padding: 4px 7px;
  border-radius: 6px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.05));
  color: var(--muted, #aab4c3);
  font-size: 11px;
}
.dust2-round-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  color: var(--muted, #8d97a8);
  font-size: 11px;
}
.dust2-round-meta span {
  padding: 3px 7px;
  border-radius: 5px;
  background: var(--light-subtle, rgba(255, 255, 255, 0.05));
}
.dust2-round-review {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--light-line, rgba(255, 255, 255, 0.08));
  display: grid;
  gap: 8px;
}
.dust2-review-headline {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  color: var(--muted, #aab4c3);
  font-size: 12px;
}
.dust2-review-headline strong.win {
  color: var(--light-green, #8de0b4);
}
.dust2-review-headline strong.loss {
  color: var(--light-red, #ff9d9d);
}
.dust2-review-lines {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--muted, #aab4c3);
  font-size: 12px;
  line-height: 1.6;
}
.dust2-review-lines strong {
  color: var(--light-warm, #ffb27d);
}
.dust2-review-lines span {
  flex-basis: 100%;
}
.dust2-review-lines.suggestions strong {
  color: var(--light-green, #8de0b4);
}

@media (max-width: 760px) {
  .dust2-badge,
  .dust2-confidence {
    justify-self: start;
  }
  .dust2-head,
  .dust2-section-head,
  .dust2-team-picker {
    display: grid;
  }
  .dust2-team-picker select {
    width: 100%;
    max-width: none;
    min-width: 0;
  }
  .dust2-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .dust2-impact-grid {
    grid-template-columns: 1fr;
  }
  .dust2-round-body {
    display: grid;
  }
}
</style>
