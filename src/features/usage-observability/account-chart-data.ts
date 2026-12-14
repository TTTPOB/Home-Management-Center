export type AccountChartSeries = {
  id: string
  label: string
  values: (number | null)[]
  total: number
}

export type BucketRange = [start: number, end: number]

export function groupAccountSeries(
  series: AccountChartSeries[],
  bucketCount: number,
  expanded: boolean,
  selectedId: string | null,
  otherLabel: string,
) {
  // Synthetic keys cannot collide with API ids or be interpreted as Recharts property paths.
  const ranked = [...series]
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id))
    .map((item, rank) => ({ ...item, key: `series${rank}`, rank }))
  if (expanded || ranked.length <= 6) return ranked

  const head = ranked.slice(0, 6)
  const tail = ranked.slice(6)
  const selectedIndex = tail.findIndex((item) => item.id === selectedId)
  if (selectedIndex !== -1) {
    const [selected] = tail.splice(selectedIndex, 1, head[5])
    head[5] = selected!
  }
  const values = Array.from({ length: bucketCount }, (_, index) => {
    let known = 0
    let hasMissingPrice = false
    for (const item of tail) {
      const value = item.values[index]
      if (value == null) hasMissingPrice = true
      else known += value
    }
    // An inactive series contributes zero, which must not disguise an unpriced bucket.
    return known === 0 && hasMissingPrice ? null : known
  })
  return [
    ...head,
    {
      id: null,
      key: 'other',
      rank: -1,
      label: otherLabel,
      total: tail.reduce((sum, item) => sum + item.total, 0),
      values,
    },
  ]
}

export function accumulateAccountValues(values: (number | null)[]) {
  let subtotal = 0
  return values.map((value) => {
    if (value === null) return null
    subtotal += value
    return subtotal
  })
}

export function bucketAtFraction(range: BucketRange, fraction: number) {
  const [start, end] = range
  return start + Math.round((end - start) * Math.max(0, Math.min(1, fraction)))
}

export function panBucketRange(range: BucketRange, count: number, offset: number): BucketRange {
  const span = range[1] - range[0]
  const start = Math.max(0, Math.min(count - 1 - span, range[0] + offset))
  return [start, start + span]
}

export function zoomBucketRange(
  range: BucketRange,
  count: number,
  fraction: number,
  direction: number,
): BucketRange {
  const span = range[1] - range[0]
  const step = Math.max(1, Math.round(span * 0.2))
  const nextSpan = Math.max(1, Math.min(count - 1, span + Math.sign(direction) * step))
  const start = Math.round(range[0] + (span - nextSpan) * fraction)
  return panBucketRange([start, start + nextSpan], count, 0)
}
