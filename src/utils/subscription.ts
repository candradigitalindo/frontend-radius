export interface SubscriptionStatus {
  plan?: string | null
  plan_expires_at?: string | null
}

// Keep the same exemptions as the backend subscription guard.
export function isSubscriptionExpired(subscription?: SubscriptionStatus | null): boolean {
  const plan = (subscription?.plan || '').toLowerCase().trim()
  if (!plan || plan === 'gratis' || plan === 'free' || plan === 'trial') return false
  const expiresAt = subscription?.plan_expires_at
  return !!expiresAt && new Date(expiresAt).getTime() < Date.now()
}
