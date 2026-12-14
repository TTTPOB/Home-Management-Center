import axios from 'axios'
import { describe, expect, test } from 'bun:test'

import {
  type AccountFilters,
  type AccountGroup,
  type AccountMetric,
  accountOptions,
  buildAccountSeries,
} from '../src/features/usage-observability/account-series'
import {
  type AccountCell,
  type AccountTrends,
  fetchAccountTrends,
} from '../src/lib/api/management/account-trends'

const query = {
  from: '2026-01-01T00:00:00Z',
  to: '2026-01-01T04:00:00Z',
  interval: 'auto',
  timezone: 'Asia/Shanghai',
}
const buckets = [0, 1, 2, 3].map((hour) => `2026-01-01T0${hour}:00:00Z`)
const row = (overrides: Partial<AccountCell> = {}): AccountCell => ({
  bucket: 0,
  credentialId: 'cred-1',
  credentialLabel: 'Upstream',
  userId: 1,
  username: 'Build',
  apiKeyId: 10,
  keyLabel: 'Client',
  model: 'alpha',
  requests: 1,
  tokens: 100,
  amount: 2,
  pricedRequests: 1,
  ...overrides,
})
const data: AccountTrends = {
  ...query,
  interval: 'hour',
  buckets,
  cells: [
    row(),
    row({ bucket: 0, model: 'beta', requests: 2, amount: null, pricedRequests: 0 }),
    row({ bucket: 1, requests: 5, amount: null, pricedRequests: 0 }),
    row({ bucket: 2, amount: 0 }),
    row({ bucket: 0, credentialId: 'cred-2', userId: 2, apiKeyId: 20, amount: 3 }),
    row({ bucket: 2, credentialId: 'cred-2', userId: 2, apiKeyId: 20, amount: 4 }),
    row({
      bucket: 2,
      credentialId: '',
      credentialLabel: '',
      userId: 0,
      username: '',
      apiKeyId: 0,
      keyLabel: '',
      model: '',
      requests: 3,
      amount: null,
      pricedRequests: 0,
    }),
    row({ credentialId: 'cred-empty', apiKeyId: 30, requests: 0, tokens: 0, pricedRequests: 0 }),
  ],
}

function build(group: AccountGroup, metric: AccountMetric, filters: AccountFilters = {}) {
  return buildAccountSeries(data, group, metric, filters, 'Unknown')
}

describe('account trend series', () => {
  test('orders amounts by known total and distinguishes absent, unpriced and free bins', () => {
    expect(build('credential', 'amount')).toEqual({
      requests: 14,
      pricedRequests: 4,
      series: [
        { id: 'cred-2', label: 'Upstream (cred-2)', values: [3, 0, 4, 0], total: 7 },
        { id: 'cred-1', label: 'Upstream (cred-1)', values: [2, null, 0, 0], total: 2 },
        { id: '', label: 'Unknown', values: [0, 0, null, 0], total: 0 },
      ],
    })
  })

  test('applies every filter, including the grouping dimension when provided', () => {
    const filters = { credential: 'cred-1', user: '1', key: '10', model: 'beta' }
    expect(build('key', 'requests', filters)).toEqual({
      requests: 2,
      pricedRequests: 0,
      series: [{ id: '10', label: 'Client', values: [2, 0, 0, 0], total: 2 }],
    })
    for (const dimension of ['credential', 'user', 'key', 'model'] as const) {
      expect(build('key', 'requests', { ...filters, [dimension]: 'missing' })).toEqual({
        requests: 0,
        pricedRequests: 0,
        series: [],
      })
    }
    expect(
      build('model', 'requests', { ...filters, model: undefined }).series.map(
        (series) => series.id,
      ),
    ).toEqual(['alpha', 'beta'])
  })

  test('retains and filters unassigned identities without confusing them with no filter', () => {
    expect(build('user', 'tokens', { credential: '', key: '0', model: '' })).toEqual({
      requests: 3,
      pricedRequests: 0,
      series: [{ id: '0', label: 'Unknown', values: [0, 0, 100, 0], total: 100 }],
    })
    expect(build('key', 'tokens').series.map(({ label }) => label)).toEqual([
      'Client (10)',
      'Client (20)',
      'Unknown',
    ])
  })

  test('cascades options using the same identity and request order without reading buckets', () => {
    const cellsOnly = {
      ...data,
      get buckets(): string[] {
        throw new Error('Options do not read time buckets')
      },
    }
    const filters = { model: 'alpha' }
    expect(accountOptions(cellsOnly, 'user', filters, 'Unknown')).toEqual([
      { id: '1', label: 'Build (1)' },
      { id: '2', label: 'Build (2)' },
    ])
    expect(accountOptions(cellsOnly, 'key', { ...filters, user: '2' }, 'Unknown')).toEqual([
      { id: '20', label: 'Client' },
    ])
  })

  test('a later priced cell replaces an unpriced bucket, including a zero amount', () => {
    const result = buildAccountSeries(
      {
        ...data,
        cells: [row({ amount: null, pricedRequests: 0 }), row({ amount: 0 })],
      },
      'credential',
      'amount',
      {},
      'Unknown',
    )
    expect(result).toEqual({
      requests: 2,
      pricedRequests: 1,
      series: [{ id: 'cred-1', label: 'Upstream', values: [0, 0, 0, 0], total: 0 }],
    })
  })
})

test('fetches the management endpoint and maps only contracted fields', async () => {
  const previousAdapter = axios.defaults.adapter
  const controller = new AbortController()
  const { amount, model, requests, tokens, bucket } = data.cells[6]
  axios.defaults.adapter = async (config) => {
    expect(config.baseURL).toBe('http://localhost:8327/v8/management')
    expect(config.url).toBe('/usage/account-trends')
    expect(config.params).toEqual(query)
    expect(config.signal).toBe(controller.signal)
    return {
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: {
        ...query,
        interval: 'hour',
        buckets,
        cells: [
          {
            amount,
            model,
            requests,
            tokens,
            bucket,
            credential_id: '',
            credential_label: '',
            user_id: 0,
            username: '',
            api_key_id: 0,
            key_label: '',
            priced_requests: 0,
            api_key: 'fixture-only',
            email: 'fixture@example.test',
          },
        ],
      },
    }
  }
  try {
    const trends = await fetchAccountTrends(
      { baseUrl: 'http://localhost:8327', managementKey: 'fixture' },
      query,
      controller.signal,
    )
    expect(trends).toEqual({ ...query, interval: 'hour', buckets, cells: [data.cells[6]] })
  } finally {
    axios.defaults.adapter = previousAdapter
  }
})
