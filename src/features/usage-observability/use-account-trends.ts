import { useState } from 'react'

import { useQuery } from '@tanstack/react-query'

import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useManagementSession } from '@/features/observability/use-management-session'
import { fetchAccountTrends } from '@/lib/api/management/account-trends'
import { toManagementApiError } from '@/lib/api/management/client'
import { fetchQuotaCredentialDetail, fetchQuotaSnapshot } from '@/lib/api/management/quota'

import { type AccountRange, recentRange, windowRange, zoomRange } from './account-range'

export function useAccountTrends() {
  const { t } = useTranslation()
  const connection = useManagementSession()
  const { session, connectedAt, connected, capabilityReady, capabilities } = connection
  const enabled = connected && capabilityReady && Boolean(session.managementKey)
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [interval, setInterval] = useState('auto')
  const [ranges, setRanges] = useState<AccountRange[]>(() => [recentRange('24h')])
  const [advanced, setAdvanced] = useState(false)
  const [reference, setReference] = useState('')
  const range = ranges[ranges.length - 1]
  const duration = range.to - range.from
  const params = {
    from: new Date(range.from).toISOString(),
    to: new Date(range.to).toISOString(),
    timezone: zone,
    interval:
      interval !== 'auto'
        ? interval
        : duration <= 6 * 3600000
          ? 'minute'
          : duration <= 14 * 86400000
            ? 'hour'
            : 'auto',
  }
  const identity = [session.baseUrl, connectedAt]
  const trends = useQuery({
    queryKey: ['usage-account-trends', ...identity, params],
    enabled,
    retry: false,
    staleTime: 30000,
    gcTime: 120000,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => fetchAccountTrends(session, params, signal),
  })
  const references = useQuery({
    queryKey: ['account-trend-references', ...identity],
    enabled: enabled && capabilities.quotaSnapshots && advanced,
    staleTime: 60000,
    retry: false,
    queryFn: ({ signal }) => fetchQuotaSnapshot(session, { limit: 100, offset: 0 }, signal),
  })
  const windows = useQuery({
    queryKey: ['account-trend-windows', ...identity, reference],
    enabled: enabled && advanced && capabilities.quotaSnapshotDetails && !!reference,
    staleTime: 30000,
    retry: false,
    queryFn: ({ signal }) => fetchQuotaCredentialDetail(session, reference, signal),
  })
  const follow = range.cycle
  const refresh = async () => {
    if (range.preset) setRanges([recentRange(range.preset)])
    else if (follow) {
      try {
        const detail = await fetchQuotaCredentialDetail(session, follow.id)
        const window = detail.windows.find(
          (w) => w.windowSeconds === follow.seconds && w.scope === 'account',
        )
        const next = window && windowRange(follow.id, window, follow.previous)
        if (!next) throw new Error()
        if (next.from === range.from && next.to === range.to) await trends.refetch()
        else setRanges([next])
      } catch {
        toast.error(t('usagePage.analysis.noWindow'))
      }
    } else await trends.refetch()
  }
  const zoom = (start: number, end: number) => {
    if (!trends.data) return
    const next = zoomRange(range, trends.data.buckets, start, end)
    if (next) setRanges([...ranges, next])
  }
  return {
    ...connection,
    zone,
    setZone,
    interval,
    setInterval,
    range,
    advanced,
    setAdvanced,
    reference,
    setReference,
    references,
    windows,
    trends,
    error: trends.error ? toManagementApiError(trends.error) : null,
    refresh,
    zoom,
    zoomed: ranges.length > 1,
    back: () => setRanges(ranges.slice(0, -1)),
    restore: () => setRanges(ranges.slice(0, 1)),
    apply: (value: AccountRange) => {
      setRanges([value])
      setAdvanced(false)
    },
  }
}
