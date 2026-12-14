import { createManagementClient } from './client'
import type { ManagementSessionInput } from './types'

export type AccountCell = {
  bucket: number
  credentialId: string
  credentialLabel: string
  userId: number
  username: string
  apiKeyId: number
  keyLabel: string
  model: string
  requests: number
  tokens: number
  amount: number | null
  pricedRequests: number
}

export type AccountTrends = {
  from: string
  to: string
  interval: string
  timezone: string
  buckets: string[]
  cells: AccountCell[]
}

type AccountTrendsQuery = Pick<AccountTrends, 'from' | 'to' | 'timezone' | 'interval'>

type AccountCellDto = Omit<
  AccountCell,
  'credentialId' | 'credentialLabel' | 'userId' | 'apiKeyId' | 'keyLabel' | 'pricedRequests'
> & {
  credential_id: string
  credential_label: string
  user_id: number
  api_key_id: number
  key_label: string
  priced_requests: number
}

type AccountTrendsDto = Omit<AccountTrends, 'cells'> & { cells: AccountCellDto[] }

export async function fetchAccountTrends(
  session: ManagementSessionInput,
  query: AccountTrendsQuery,
  signal?: AbortSignal,
): Promise<AccountTrends> {
  const client = createManagementClient(session)
  const { data } = await client.get<AccountTrendsDto>('/usage/account-trends', {
    params: query,
    signal,
  })

  return {
    from: data.from,
    to: data.to,
    interval: data.interval,
    timezone: data.timezone,
    buckets: data.buckets,
    cells: data.cells.map((cell) => ({
      bucket: cell.bucket,
      credentialId: cell.credential_id,
      credentialLabel: cell.credential_label,
      userId: cell.user_id,
      username: cell.username,
      apiKeyId: cell.api_key_id,
      keyLabel: cell.key_label,
      model: cell.model,
      requests: cell.requests,
      tokens: cell.tokens,
      amount: cell.amount,
      pricedRequests: cell.priced_requests,
    })),
  }
}
