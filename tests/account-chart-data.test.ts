import { describe, expect, test } from 'bun:test'

import {
  accumulateAccountValues,
  bucketAtFraction,
  groupAccountSeries,
  panBucketRange,
  zoomBucketRange,
} from '../src/features/usage-observability/account-chart-data'

const series = Array.from({ length: 8 }, (_, index) => ({
  id: `credential.${index}`,
  label: String(index),
  values: index === 0 ? [null, 2, 0] : index === 1 ? [0, null, 0] : [0, 0, index],
  total: index,
}))

describe('account chart series', () => {
  test('preserves known subtotals without treating an unpriced bucket as zero', () => {
    const grouped = groupAccountSeries(series, 3, false, null, 'Other')
    expect(grouped).toHaveLength(7)
    expect(grouped.slice(0, 6).map((item) => item.id)).toEqual(
      series
        .slice(2)
        .reverse()
        .map((item) => item.id),
    )
    expect(grouped.at(-1)).toMatchObject({ id: null, values: [null, 2, 0], total: 1 })
    expect(groupAccountSeries(series, 3, true, null, 'Other')).toHaveLength(8)
  })

  test('keeps an externally selected series visible and does not duplicate its total', () => {
    const grouped = groupAccountSeries(series, 3, false, series[0]!.id, 'Other')
    expect(grouped[5]?.key).toBe('series7')
    expect(grouped[5]?.id).toBe(series[0]!.id)
    expect(grouped.reduce((sum, item) => sum + item.total, 0)).toBe(28)
  })

  test('cumulative values resume from known subtotal after a visible gap', () => {
    expect(accumulateAccountValues([3, null, 0, 2])).toEqual([3, null, 3, 5])
  })
})

describe('account chart viewport', () => {
  test('maps chart coordinates back to inclusive original bucket indices', () => {
    expect(bucketAtFraction([4, 12], -0.1)).toBe(4)
    expect(bucketAtFraction([4, 12], 0.5)).toBe(8)
    expect(bucketAtFraction([4, 12], 1.2)).toBe(12)
  })

  test('anchors wheel zoom and clamps panning without changing its span', () => {
    expect(zoomBucketRange([0, 20], 21, 0.5, -1)).toEqual([2, 18])
    expect(zoomBucketRange([2, 18], 21, 0.5, 1)).toEqual([1, 20])
    expect(panBucketRange([2, 18], 21, 9)).toEqual([4, 20])
    expect(panBucketRange([2, 18], 21, -9)).toEqual([0, 16])
  })
})
