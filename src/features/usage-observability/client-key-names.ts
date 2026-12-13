import type { AccessKeyResource } from '@/lib/api/management/access-keys'
import type { RequestEventFilters } from '@/lib/api/management/request-events'
import type { UsageAggregateItem } from '@/lib/api/management/usage-logs'

export type ClientKeyNames = ReadonlyMap<number, string>

export function indexClientKeys(resources: AccessKeyResource[]): ClientKeyNames {
  const names = new Map<number, string>()
  for (const { numericId, displayName, value } of resources) {
    if (numericId == null || !Number.isSafeInteger(numericId) || numericId <= 0) continue
    const name = displayName?.trim() ?? ''
    names.set(numericId, value && name.includes(value) ? '' : name)
  }
  return names
}

export function clientKeyLabel(
  names: ClientKeyNames,
  id: number | null | undefined,
  fallback?: string | null,
) {
  if (id == null || !Number.isSafeInteger(id) || id <= 0) return fallback
  const name = names.get(id)
  return name ? `${name} (api-key-${id})` : fallback || `api-key-${id}`
}

export function resolveClientKeySearch(names: ClientKeyNames, value: string) {
  const term = value.trim().toLowerCase()
  if (!term || /^api-key-\d+$/.test(term)) return value
  const matches = Array.from(names).filter(([, name]) => name.toLowerCase() === term)
  return matches.length === 1 ? `api-key-${matches[0][0]}` : value
}

export function resolveRequestFilters(names: ClientKeyNames, draft: RequestEventFilters) {
  const clientKey = resolveClientKeySearch(names, draft.clientKey)
  return clientKey === draft.clientKey ? draft : { ...draft, clientKey }
}

export function rankingLabel(names: ClientKeyNames, item: UsageAggregateItem, group: string) {
  if (group !== 'client_key') return item.label
  const id = item.metadata.api_key_id ?? item.id
  const numericId = typeof id === 'string' && /^[1-9]\d*$/.test(id) ? Number(id) : id
  return typeof numericId === 'number' ? clientKeyLabel(names, numericId, item.label) : item.label
}
