<script setup lang="ts">
import { version } from '../../package.json'
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useSocialStore } from '@/stores/social'
import { useToastStore } from '@/stores/toast'
import { errorMessage } from '@/api/http'
import { featureFlags, hasMocks, mockModules } from '@/app/config'
import { moduleNavigation } from '@/app/modules'
import { backgroundTheme as theme, setBackgroundTheme } from '@/app/theme'
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const social = useSocialStore()
function refreshSocial() {
  if (featureFlags.social) void social.refresh()
}
watch(() => [auth.user?.id, route.fullPath], refreshSocial, { immediate: true })
onMounted(() => window.addEventListener('focus', refreshSocial))
onBeforeUnmount(() => window.removeEventListener('focus', refreshSocial))
const toast = useToastStore()
const mobileOpen = ref(false)
const themes = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
] as const
watch(theme, (value) => (document.documentElement.dataset.theme = value), {
  immediate: true,
  flush: 'sync',
})

const nav = moduleNavigation
const active = (path: string) =>
  path === '/friends' && route.meta.featureId === 'social'
    ? true
    : path === '/'
      ? route.path === '/'
      : route.path.startsWith(path)
watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)
async function signOut() {
  try {
    await auth.signOut()
    toast.show('已退出登录')
  } catch (error) {
    toast.show(errorMessage(error), 'error')
  } finally {
    void router.push('/')
  }
}
</script>
<template>
  <div
    class="workspace"
    :class="{ 'training-workspace': route.meta.featureId === 'training' }"
    :data-theme="theme"
  >
    <button
      v-if="mobileOpen"
      class="sidebar-backdrop"
      aria-label="关闭导航"
      @click="mobileOpen = false"
    />
    <aside class="sidebar" :class="{ open: mobileOpen }">
      <RouterLink to="/" class="brand"
        ><span class="brand-mark"><AppIcon name="crosshair" :size="25" /></span
        ><span>CS DEMO<span class="brand-sub">MASTER</span></span></RouterLink
      >
      <nav aria-label="主导航">
        <RouterLink
          v-for="item in nav"
          :key="item.path"
          :to="item.path"
          class="nav-item"
          :class="{ active: active(item.path) }"
          ><AppIcon :name="item.icon" /><span>{{ item.label }}</span
          ><span
            v-if="item.path === '/friends' && social.incoming.length"
            class="tiny-tag"
            :aria-label="`${social.incoming.length} 条好友申请`"
            >{{ social.incoming.length }}</span
          ><span v-if="item.badge" class="tiny-tag">{{ item.badge }}</span></RouterLink
        >
      </nav>
      <div class="sidebar-bottom">
        <fieldset class="background-theme">
          <legend>背景主题</legend>
          <div class="theme-options">
            <label v-for="option in themes" :key="option.value" class="theme-option">
              <input
                class="visually-hidden"
                type="radio"
                name="background-theme"
                :value="option.value"
                :checked="theme === option.value"
                @change="setBackgroundTheme(option.value)"
              />
              <span class="theme-option-label">
                <span class="theme-swatch" :class="option.value" aria-hidden="true" />
                {{ option.label }}
              </span>
            </label>
          </div>
        </fieldset>
        <div class="team-credit">
          Software Clan <span>v{{ version }}</span>
        </div>
      </div>
    </aside>
    <div class="workspace-main">
      <header class="topbar">
        <div class="breadcrumb">
          <button class="icon-button mobile-menu" aria-label="打开导航" @click="mobileOpen = true">
            <AppIcon name="menu" /></button
          ><span class="muted">工作台</span><span class="breadcrumb-divider">/</span
          ><strong>{{ route.meta.title }}</strong>
        </div>
        <div class="top-actions">
          <span v-if="hasMocks" class="demo-label">{{
            mockModules.auth && mockModules.profile ? '演示模式' : '部分功能演示'
          }}</span
          ><RouterLink v-if="auth.user && featureFlags.profile" to="/profile" class="user-pill"
            ><UserAvatar :src="auth.user.avatar" :name="auth.user.nickname" /><span>{{
              auth.user.nickname
            }}</span></RouterLink
          ><span v-else-if="auth.user" class="user-pill"
            ><UserAvatar :src="auth.user.avatar" :name="auth.user.nickname" /><span>{{
              auth.user.nickname
            }}</span></span
          ><RouterLink v-else to="/login" class="button secondary compact">登录 / 注册</RouterLink
          ><button
            v-if="auth.user"
            class="icon-button"
            aria-label="退出登录"
            title="退出登录"
            @click="signOut"
          >
            <AppIcon name="logout" :size="18" />
          </button>
        </div>
      </header>
      <main id="main-content" class="main-content"><slot /></main>
      <footer class="page-footer"><span>CS Demo Master</span><span>Software Clan</span></footer>
    </div>
  </div>
</template>
<style scoped>
.background-theme {
  min-width: 0;
  margin: 0 0 20px;
  padding: 0;
  border: 0;
}
.background-theme legend {
  margin-bottom: 9px;
  padding: 0;
  color: var(--muted);
  font-size: 12px;
}
.theme-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.theme-option {
  cursor: pointer;
}
.theme-option-label {
  display: flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--muted);
  font-size: 12px;
}
.theme-option input:checked + .theme-option-label {
  border-color: var(--orange);
  background: var(--shell-selected);
  color: var(--shell-text);
}
.theme-option input:focus-visible + .theme-option-label {
  outline: 2px solid var(--orange);
  outline-offset: 2px;
}
.theme-option:hover .theme-option-label {
  color: var(--shell-text);
}
.theme-swatch {
  width: 12px;
  height: 12px;
  border: 1px solid #81827e;
  border-radius: 50%;
}
.theme-swatch.dark {
  background: #181a1c;
}
.theme-swatch.light {
  background: #f7f2e9;
}
</style>
