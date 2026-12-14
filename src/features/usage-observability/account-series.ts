import type { AccountCell, AccountTrends } from '@/lib/api/management/account-trends'

export type AccountGroup = 'credential' | 'user' | 'key' | 'model'
export type AccountMetric = 'amount' | 'requests' | 'tokens'
export type AccountFilters = Partial<Record<AccountGroup, string>>

type AccountSeries = { id: string; label: string; values: (number | null)[]; total: number }
type PendingSeries = { label: string; buckets?: Map<number, number | null>; total: number }

function accountId(cell: AccountCell, group: AccountGroup): string {
  switch (group) {
    case 'credential':
      return cell.credentialId
    case 'user':
      return String(cell.userId)
    case 'key':
      return String(cell.apiKeyId)
    case 'model':
      return cell.model
  }
}

function accountLabel(cell: AccountCell, group: AccountGroup, unknownLabel: string): string {
  switch (group) {
    case 'credential':
      return cell.credentialId ? cell.credentialLabel.trim() : unknownLabel
    case 'user':
      return cell.userId ? cell.username.trim() : unknownLabel
    case 'key':
      return cell.apiKeyId ? cell.keyLabel.trim() : unknownLabel
    case 'model':
      return cell.model || unknownLabel
  }
}

function collectAccounts(
  data: AccountTrends,
  group: AccountGroup,
  filters: AccountFilters,
  unknownLabel: string,
  metric?: AccountMetric,
) {
  const accounts = new Map<string, PendingSeries>()
  const activeFilters = (Object.keys(filters) as AccountGroup[]).filter(
    (dimension) => filters[dimension] !== undefined,
  )
  let requests = 0
  let pricedRequests = 0

  for (const cell of data.cells) {
    if (
      cell.requests <= 0 ||
      activeFilters.some((dimension) => filters[dimension] !== accountId(cell, dimension))
    ) {
      continue
    }

    requests += cell.requests
    pricedRequests += cell.pricedRequests

    const id = accountId(cell, group)
    let account = accounts.get(id)
    if (!account) {
      account = { label: '', buckets: metric && new Map(), total: 0 }
      accounts.set(id, account)
    }
    account.label ||= accountLabel(cell, group, unknownLabel)

    const value = cell[metric ?? 'requests']
    account.total += value ?? 0
    if (account.buckets) {
      const prior = account.buckets.get(cell.bucket)
      // A populated amount bucket is null only if none of its requests are priced.
      if (value !== null) {
        account.buckets.set(cell.bucket, (prior ?? 0) + value)
      } else if (prior === undefined) {
        account.buckets.set(cell.bucket, null)
      }
    }
  }

  const labelCounts = new Map<string, number>()
  for (const [id, account] of accounts) {
    account.label ||= id
    labelCounts.set(account.label, (labelCounts.get(account.label) ?? 0) + 1)
  }
  const ordered = Array.from(accounts, ([id, { label, buckets, total }]) => ({
    id,
    label: (labelCounts.get(label) ?? 0) > 1 && id ? `${label} (${id})` : label,
    buckets,
    total,
  })).sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label) || a.id.localeCompare(b.id),
  )

  return { ordered, requests, pricedRequests }
}

export function accountOptions(
  data: AccountTrends,
  group: AccountGroup,
  filters: AccountFilters,
  unknownLabel: string,
): { id: string; label: string }[] {
  return collectAccounts(data, group, filters, unknownLabel).ordered.map(({ id, label }) => ({
    id,
    label,
  }))
}

export function buildAccountSeries(
  data: AccountTrends,
  group: AccountGroup,
  metric: AccountMetric,
  filters: AccountFilters,
  unknownLabel: string,
): { series: AccountSeries[]; requests: number; pricedRequests: number } {
  const { ordered, requests, pricedRequests } = collectAccounts(
    data,
    group,
    filters,
    unknownLabel,
    metric,
  )

  const series = ordered.map(({ id, label, buckets, total }) => ({
    id,
    label,
    values: data.buckets.map((_, index) => {
      const value = buckets?.get(index)
      return value === undefined ? 0 : value
    }),
    total,
  }))

  return { series, requests, pricedRequests }
}
