export type CacheHitTone = 'good' | 'warn' | 'low' | 'none'

export function cacheHitTone(rate: number | null): CacheHitTone {
  if (rate === null || !Number.isFinite(rate)) {
    return 'none'
  }
  if (rate >= 0.7) {
    return 'good'
  }
  if (rate >= 0.4) {
    return 'warn'
  }
  return 'low'
}

export function formatCompactTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0'
  }
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(value >= 10_000_000_000 ? 1 : 2)}B`
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 1 : 2)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1)}K`
  }
  return String(Math.round(value))
}

export function formatUsdCost(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—'
  }
  if (value === 0) {
    return '$0.00'
  }
  if (value < 0.01) {
    return `$${value.toFixed(4)}`
  }
  return `$${value.toFixed(2)}`
}
