import type { QuotaWindow } from '@/lib/api/management/quota'

const hours = { '6h': 6, '24h': 24, '7d': 168, '30d': 720, '90d': 2160 }
export type Preset = keyof typeof hours
export type AccountRange = {
  from: number
  to: number
  preset?: Preset
  cycle?: { id: string; seconds: number; previous: number }
}

export function recentRange(preset: Preset, now = Date.now()): AccountRange {
  return { from: now - hours[preset] * 3600000, to: now, preset }
}

export function windowRange(
  id: string,
  window: QuotaWindow,
  previous: number,
  now = Date.now(),
): AccountRange | null {
  const seconds = window.windowSeconds
  const reset = Date.parse(window.resetAt ?? '')
  if (
    !seconds ||
    seconds <= 0 ||
    !Number.isFinite(reset) ||
    reset <= now ||
    reset - seconds * 1000 >= now
  )
    return null
  const end = reset - previous * seconds * 1000
  return { from: end - seconds * 1000, to: Math.min(end, now), cycle: { id, seconds, previous } }
}

export function dateInput(timestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(timestamp)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return [values.year, values.month, values.day].join('-') + 'T' + values.hour + ':' + values.minute
}

// Match the wall clock in the chosen zone, rejecting skipped local times at DST transitions.
export function parseInput(value: string, zone: string) {
  const target = Date.parse(value + ':00Z')
  if (!Number.isFinite(target)) return NaN
  let instant = target
  for (let i = 0; i < 3; i++) {
    const local = dateInput(instant, zone)
    if (local === value) return instant
    instant += target - Date.parse(local + ':00Z')
  }
  return NaN
}

export function zoomRange(range: AccountRange, buckets: string[], start: number, end: number) {
  const from = Math.max(range.from, Date.parse(buckets[start]))
  const to = buckets[end + 1] ? Math.min(range.to, Date.parse(buckets[end + 1])) : range.to
  return from < to && (from !== range.from || to !== range.to) ? { from, to } : null
}
