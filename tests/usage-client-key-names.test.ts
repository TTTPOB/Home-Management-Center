import axios from 'axios'
import { describe, expect, test } from 'bun:test'

import {
  clientKeyLabel,
  indexClientKeys,
  rankingLabel,
  resolveClientKeySearch,
  resolveRequestFilters,
} from '../src/features/usage-observability/client-key-names'
import { normalizeAccessKey } from '../src/lib/api/management/access-keys'
import {
  defaultRequestEventFilters,
  fetchRequestEvents,
} from '../src/lib/api/management/request-events'
import {
  type UsageAggregateItem,
  defaultUsageFilters,
  fetchUsageRecords,
} from '../src/lib/api/management/usage-logs'

const names = indexClientKeys(
  [
    { id: 1, display_name: ' 研发助手 ', api_key: 'private-fixture' },
    { id: 10, display_name: 'Build bot' },
    { id: 20, display_name: 'Build bot' },
    { id: 30, display_name: ' ' },
    { id: 31, display_name: 'oops private-fixture', api_key: 'private-fixture' },
    { display_name: 'Missing ID' },
  ].map(normalizeAccessKey),
)

describe('usage client key identities', () => {
  test('projects names only, retains duplicate IDs separately and never guesses from labels', () => {
    expect([...names]).toEqual([
      [1, '研发助手'],
      [10, 'Build bot'],
      [20, 'Build bot'],
      [30, ''],
      [31, ''],
    ])
    expect(clientKeyLabel(names, 1, 'api-key-10')).toBe('研发助手 (api-key-1)')
    expect(clientKeyLabel(names, 10)).toBe('Build bot (api-key-10)')
    expect(clientKeyLabel(names, 30)).toBe('api-key-30')
    expect(clientKeyLabel(names, 200, 'masked')).toBe('masked')
    expect(clientKeyLabel(names, null, 'api-key-1')).toBe('api-key-1')
  })
  test('matches aggregate metadata or numeric group ID only for client-key groups', () => {
    const item = { id: '10', label: 'original', metadata: { api_key_id: 1 } } as UsageAggregateItem
    expect(rankingLabel(names, item, 'client_key')).toBe('研发助手 (api-key-1)')
    expect(rankingLabel(names, item, 'user')).toBe('original')
    expect(rankingLabel(names, { ...item, metadata: {} }, 'client_key')).toBe(
      'Build bot (api-key-10)',
    )
    expect(rankingLabel(names, { ...item, id: '10abc', metadata: {} }, 'client_key')).toBe(
      'original',
    )
  })
  test('a pause on a shorter key name resolves the query without overwriting the input', () => {
    const keys = new Map([
      [1, '研发'],
      [10, '研发助手'],
    ])
    const draft = { ...defaultRequestEventFilters, clientKey: '研发' }
    expect(resolveRequestFilters(keys, draft).clientKey).toBe('api-key-1')
    expect(draft.clientKey).toBe('研发')
    const continued = { ...draft, clientKey: draft.clientKey + '助手' }
    expect(resolveRequestFilters(keys, continued).clientKey).toBe('api-key-10')
    expect(continued.clientKey).toBe('研发助手')
    const picked = { ...draft, clientKey: 'api-key-10' }
    expect(resolveRequestFilters(keys, picked)).toBe(picked)
  })
  test('only unique exact names resolve automatically', () => {
    expect(resolveClientKeySearch(names, '研发')).toBe('研发')
    expect(resolveClientKeySearch(names, 'build bot')).toBe('build bot')
    expect(resolveClientKeySearch(names, ' 研发助手 ')).toBe('api-key-1')
  })
  test('filters both paginated endpoints by exact ID, retaining legacy text filters', async () => {
    const original = axios.defaults.adapter
    const params: Record<string, unknown>[] = []
    axios.defaults.adapter = async (config) => {
      params.push(config.params)
      return { config, status: 200, statusText: 'OK', headers: {}, data: { items: [], total: 0 } }
    }
    try {
      const session = { baseUrl: 'http://localhost', managementKey: 'fixture' }
      await fetchRequestEvents(session, {
        ...defaultRequestEventFilters,
        clientKey: 'api-key-1',
        offset: 50,
      })
      await fetchUsageRecords(session, {
        ...defaultUsageFilters,
        clientKey: 'api-key-1',
        offset: 50,
      })
      await fetchRequestEvents(session, { ...defaultRequestEventFilters, clientKey: 'masked' })
      for (const query of params.slice(0, 2)) {
        expect(query.client_key_id).toBe('1')
        expect(query.client_key).toBeUndefined()
        expect(query.offset).toBe(50)
      }
      expect(params[2].client_key).toBe('masked')
    } finally {
      axios.defaults.adapter = original
    }
  })
})
