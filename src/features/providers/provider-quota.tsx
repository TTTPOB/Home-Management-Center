import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { useManagementSession } from '@/features/observability/use-management-session'
import { InlineWindowBar } from '@/features/upstream/quota-cells'
import { useUpstreamQuotaCredentialDetail } from '@/features/upstream/use-upstream-quota'
import { clearCredentialCooldown } from '@/lib/api/management/credentials'
import { type ProviderResource, getProviderQuotaKeys } from '@/lib/api/management/providers'
import type { QuotaCredential } from '@/lib/api/management/quota'

export type ProviderQuotaState = {
  entries: Map<string, QuotaCredential>
  available: boolean
  loading: boolean
  readFailed: boolean
  truncated: boolean
  canCollect: boolean
  syncing: boolean
  collecting: Set<string>
  collect: (id: string, name: string) => Promise<void>
}

function useClearProviderCooldown() {
  const { session, capabilities } = useManagementSession()
  const { t } = useTranslation()
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: (id: string) => clearCredentialCooldown(session, id),
    onSuccess: async ({ cleared }) => {
      toast.info(
        t(
          cleared
            ? 'credentialsPage.toast.cooldownCleared'
            : 'credentialsPage.toast.cooldownNotActive',
        ),
      )
      await Promise.all(
        ['upstream-quota-snapshot', 'upstream-quota-credential'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      )
    },
    onError: (error) => toast.error(error.message),
  })
  return capabilities.credentialCooldownReset ? mutation : null
}

function ProviderQuotaActions({
  entry,
  quota,
  disabled,
}: {
  entry: QuotaCredential
  quota: ProviderQuotaState
  disabled: boolean
}) {
  const { t } = useTranslation()
  const clear = useClearProviderCooldown()
  const collecting = quota.collecting.has(entry.id) || entry.collectionStatus === 'collecting'
  const unsupported = entry.status === 'unsupported' || entry.collectionStatus === 'unsupported'
  const canCollect =
    quota.canCollect && !unsupported && !disabled && entry.credentialStatus !== 'disabled'
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {canCollect ? (
        <Button
          size="sm"
          variant="outline"
          disabled={quota.syncing || collecting || clear?.isPending}
          onClick={() => void quota.collect(entry.id, entry.name)}
        >
          {t(
            collecting
              ? 'upstreamPage.quota.actions.collecting'
              : 'upstreamPage.quota.actions.refresh',
          )}
        </Button>
      ) : null}
      {clear ? (
        <Button
          size="sm"
          variant="outline"
          disabled={clear.isPending || collecting || quota.syncing}
          onClick={() => clear.mutate(entry.id)}
        >
          {t('credentialsPage.actions.clearCooldown')}
        </Button>
      ) : null}
    </div>
  )
}

function ProviderKeyQuota({
  id,
  quota,
  detail,
  disabled,
}: {
  id: string | null
  quota: ProviderQuotaState
  detail: boolean
  disabled: boolean
}) {
  const { t, i18n } = useTranslation()
  const listed = id ? quota.entries.get(id) : null
  const needsDetail =
    id &&
    quota.available &&
    ((!listed && quota.truncated) ||
      (detail &&
        listed &&
        listed.windowCount > listed.primaryWindows.length &&
        !listed.windows.length))
  const fallback = useUpstreamQuotaCredentialDetail(needsDetail ? id : null)
  const entry = needsDetail && fallback.item?.id === id ? fallback.item : listed
  if (!quota.available) return t('upstreamPage.quota.summary.capabilityAbsentHint')
  if (!entry) {
    if (quota.readFailed || fallback.isError) return t('upstreamPage.quota.summary.readFailed')
    if (quota.loading || (needsDetail && fallback.isPending)) return t('providersPage.quotaLoading')
    return t('upstreamPage.quota.summary.recordMissing')
  }
  const windows = entry.windows.length ? entry.windows : entry.primaryWindows
  const unsupported = entry.status === 'unsupported' || entry.collectionStatus === 'unsupported'
  const state = unsupported
    ? t('upstreamPage.quota.unsupported')
    : entry.collectionStatus === 'failed'
      ? t('upstreamPage.quota.collectFailed')
      : entry.freshness === 'never'
        ? t('upstreamPage.quota.notCollected')
        : t('upstreamPage.quota.status.' + entry.status)
  const date = (time: string) => new Date(time).toLocaleString(i18n.language)
  return (
    <>
      <div className="font-medium">
        {[
          state,
          entry.freshness === 'stale' && t('upstreamPage.quota.freshness.stale'),
          (entry.collectionStatus === 'collecting' || entry.collectionStatus === 'partial') &&
            t('upstreamPage.quota.collection.' + entry.collectionStatus),
          entry.quotaBlocked && t('providersPage.quotaBlocked'),
          (quota.readFailed || fallback.isError) && t('upstreamPage.quota.summary.readFailed'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {windows.length > 0 ? (
        <span className="text-muted-foreground">{t('upstreamPage.quota.remaining')}</span>
      ) : null}
      {windows.map((window) => (
        <div key={window.id}>
          <InlineWindowBar window={window} historical={entry.freshness === 'stale'} />
          {detail && window.resetAt ? (
            <p className="text-muted-foreground">
              {t('upstreamPage.quota.summary.resetHint', { time: date(window.resetAt) })}
            </p>
          ) : null}
        </div>
      ))}
      {entry.observedAt ? (
        <p className="text-muted-foreground">
          {t('upstreamPage.quota.updatedAt', { time: date(entry.observedAt) })}
        </p>
      ) : null}
      {detail ? <ProviderQuotaActions entry={entry} quota={quota} disabled={disabled} /> : null}
    </>
  )
}

export function ProviderQuota({
  resource,
  quota,
  detail = false,
}: {
  resource: ProviderResource
  quota: ProviderQuotaState
  detail?: boolean
}) {
  const keys = getProviderQuotaKeys(resource)
  return (
    <div className="mt-2 grid min-w-0 gap-3 text-xs wrap-anywhere whitespace-normal">
      {keys.map(({ id, preview }, index) => (
        <div key={id ?? index} className="grid min-w-0 gap-1">
          {detail || keys.length > 1 ? (
            <p className="font-mono">
              {detail ? [preview, id].filter(Boolean).join(' · ') : (preview ?? id)}
            </p>
          ) : null}
          <ProviderKeyQuota id={id} quota={quota} detail={detail} disabled={resource.disabled} />
        </div>
      ))}
    </div>
  )
}
