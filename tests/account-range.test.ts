import { expect, test } from 'bun:test'

import {
  dateInput,
  parseInput,
  recentRange,
  windowRange,
  zoomRange,
} from '../src/features/usage-observability/account-range'
import { normalizeUsageRouteSearch } from '../src/features/usage-observability/usage-route'
import type { QuotaWindow } from '../src/lib/api/management/quota'

const now = Date.parse('2026-12-14T08:34:00Z')
test('direct account link coexists with overview and requests', () => {
  for (const view of ['accounts', 'requests', 'overview'])
    expect(normalizeUsageRouteSearch({ view })).toEqual({ view })
  expect(normalizeUsageRouteSearch({ view: 'unknown' })).toEqual({ view: 'overview' })
})
test('range input respects the selected zone and rejects a missing clock time', () => {
  expect(dateInput(now, 'Asia/Shanghai')).toBe('2026-12-14T16:34')
  expect(parseInput('2026-12-14T16:34', 'Asia/Shanghai')).toBe(now)
  expect(parseInput('2026-03-08T02:30', 'America/Los_Angeles')).toBeNaN()
})
test('drag zoom clips both partial edges and includes the final chosen bucket', () => {
  const range = recentRange('6h', now)
  const buckets = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(2026, 11, 14, i + 2)).toISOString(),
  )
  expect(zoomRange(range, buckets, 0, 2)).toEqual({ from: range.from, to: Date.parse(buckets[3]) })
  expect(zoomRange(range, buckets, 4, 6)).toEqual({ from: Date.parse(buckets[4]), to: range.to })
  expect(zoomRange(range, buckets, 0, 6)).toBeNull()
})
test('live cycle ends now and prior cycles use complete reset windows', () => {
  const window = { windowSeconds: 18000, resetAt: '2026-12-14T10:00:00Z' } as QuotaWindow
  const start = Date.parse('2026-12-14T05:00:00Z')
  expect(windowRange('a', window, 0, now)).toMatchObject({ from: start, to: now })
  expect(windowRange('a', window, 1, now)).toMatchObject({ from: start - 18000000, to: start })
  expect(windowRange('a', window, 0, now + 18000000)).toBeNull()
})
