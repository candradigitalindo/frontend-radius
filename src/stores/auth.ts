import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi, userApi } from '../api'
import { AUTH_SESSION_CLEARED_EVENT, clearAuthSession, getStoredAccessToken, persistAuthSession, persistTenantId } from '../api/authSession'
import { isSubscriptionExpired } from '../utils/subscription'

interface User {
  id: string
  tenant_id: string
  name: string
  email: string
  role: string
  phone: string
  plan?: string
  plan_expires_at?: string
  permissions?: string[]
}

const CACHED_USER_KEY = 'cached_user'

function loadCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function saveCachedUser(u: User | null) {
  if (u) {
    localStorage.setItem(CACHED_USER_KEY, JSON.stringify(u))
  } else {
    localStorage.removeItem(CACHED_USER_KEY)
  }
}

export const useAuthStore = defineStore('auth', () => {
  // Load cached user instantly (no API call)
  const user = ref<User | null>(loadCachedUser())
  const userRequest = ref<Promise<User | null> | null>(null)
  let initialized = false
  let sessionVersion = 0
  const isAuthenticated = computed(() => !!user.value)
  const tenantId = computed(() => user.value?.tenant_id || '')

  window.addEventListener(AUTH_SESSION_CLEARED_EVENT, () => {
    sessionVersion++
    initialized = false
    user.value = null
    userRequest.value = null
    saveCachedUser(null)
    sessionStorage.removeItem('sub_expired_data')
  })

  async function login(email: string, password: string, tenant_id?: string) {
    const { data } = await authApi.login({ email, password, tenant_id })
    setAuth(data)
    // Load preferences
    try {
      const { data: prefs } = await userApi.getPreferences()
      if (prefs.data?.theme) localStorage.setItem('app_theme', prefs.data.theme)
      if (prefs.data?.language) localStorage.setItem('app_language', prefs.data.language)
    } catch { /* ignore */ }
  }

  async function fetchUser(options: { requireFresh?: boolean } = {}) {
    const version = sessionVersion
    // Share the network request, but let callers decide whether cached data is
    // acceptable. Subscription checks must never mistake a fallback for fresh data.
    if (!userRequest.value) {
      let request: Promise<User | null> | null = null
      request = (async () => {
        try {
          const { data } = await Promise.resolve().then(() => authApi.me())
          if (version !== sessionVersion) throw new Error('Auth session changed')
          if (!data || typeof data.id !== 'string' || !data.id || typeof data.role !== 'string' || !data.role) {
            throw new Error('Invalid user response')
          }
          const isStaff = data.role !== 'superadmin' && data.role !== 'customer'
          if (isStaff && user.value?.plan && (typeof data.plan !== 'string' || !data.plan.trim())) {
            throw new Error('Missing subscription status in user response')
          }
          if (data.plan_expires_at != null &&
            (typeof data.plan_expires_at !== 'string' || !Number.isFinite(new Date(data.plan_expires_at).getTime()))) {
            throw new Error('Invalid subscription expiry in user response')
          }
          user.value = data
          saveCachedUser(data)
          if (data.tenant_id) persistTenantId(data.tenant_id)
          if (!isSubscriptionExpired(data)) sessionStorage.removeItem('sub_expired_data')
          return data
        } finally {
          if (userRequest.value === request) userRequest.value = null
        }
      })()
      userRequest.value = request
    }

    try {
      return await userRequest.value
    } catch (error: any) {
      // A final 401 means the interceptor could not restore the session. Do not
      // resurrect the old cached profile after it has cleared authentication.
      if (error.response?.status === 401 && version === sessionVersion) clearAuthSession()
      if (options.requireFresh) throw error
      return user.value
    }
  }

  function logout() {
    clearAuthSession()
  }

  function setAuth(data: any) {
    persistAuthSession(data)
    sessionVersion++
    initialized = true
    userRequest.value = null
    user.value = data.user
    saveCachedUser(data.user)
    if (data.user?.tenant_id) persistTenantId(data.user.tenant_id)
    sessionStorage.removeItem('sub_expired_data')
  }

  const role = computed(() => user.value?.role || '')
  const isSuperAdmin = computed(() => role.value === 'superadmin')
  const isCustomer = computed(() => role.value === 'customer')
  const isStaff = computed(() => role.value !== '' && role.value !== 'superadmin' && role.value !== 'customer')

  function init() {
    if (initialized) return
    const token = getStoredAccessToken()
    if (!token) {
      user.value = null
      userRequest.value = null
      saveCachedUser(null)
      return
    }
    initialized = true
    // Show the cached profile immediately, then reconcile it once per startup.
    // Token refresh alone does not update the tenant's subscription dates.
    void fetchUser()
  }

  return { user, isAuthenticated, tenantId, role, isSuperAdmin, isCustomer, isStaff, login, fetchUser, logout, init, setAuth }
})
