import { useMemo, useState } from 'react'

import { FilterX, ListFilter } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { narrowFilterGridClassName } from '@/components/shared/form-layout'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  ObservabilityDisconnectedState,
  ObservabilityLoadingState,
} from '@/features/observability/observability-components'
import { useManagementSession } from '@/features/observability/use-management-session'
import { useIsCompactViewport } from '@/hooks/use-compact-viewport'
import type { AccountTrends } from '@/lib/api/management/account-trends'

import { AccountCharts } from './account-charts'
import { AccountPicker } from './account-picker'
import {
  type AccountFilters,
  type AccountGroup,
  type AccountMetric,
  accountOptions,
  buildAccountSeries,
} from './account-series'
import { AccountTimeControls } from './account-time-controls'
import { useAccountTrends } from './use-account-trends'

const dimensions = ['credential', 'user', 'key', 'model'] as const
const facets = ['credential', 'user', 'key'] as const
const metrics = ['amount', 'requests', 'tokens'] as const

const emptyTrends: AccountTrends = {
  from: '',
  to: '',
  timezone: 'UTC',
  interval: 'auto',
  cells: [],
  buckets: [],
}

function UsageBreakdown({
  data: result,
  zoom,
}: {
  data: AccountTrends | undefined
  zoom: (from: number, to: number) => void
}) {
  const { t } = useTranslation()
  const compact = useIsCompactViewport()
  const [open, setOpen] = useState(false)
  const data = result ?? emptyTrends
  const [group, setGroup] = useState<AccountGroup>('credential')
  const [metric, setMetric] = useState<AccountMetric>('amount')
  const [cumulative, setCumulative] = useState(false)
  const [stacked, setStacked] = useState(true)
  const [filters, setFilters] = useState<AccountFilters>({})
  const [model, setModel] = useState<string | null>(null)
  const unknown = t('usagePage.analysis.unknown')
  const options = useMemo(
    () => ({
      credential: accountOptions(
        data,
        'credential',
        { ...filters, credential: undefined },
        unknown,
      ),
      user: accountOptions(data, 'user', { ...filters, user: undefined }, unknown),
      key: accountOptions(data, 'key', { ...filters, key: undefined }, unknown),
    }),
    [data, filters, unknown],
  )
  const { series, requests, pricedRequests } = useMemo(
    () => buildAccountSeries(data, group, metric, filters, unknown),
    [data, group, metric, filters, unknown],
  )
  if (!result) return null
  const reset = () => {
    setOpen(false)
    setFilters({})
    setModel(null)
    setGroup('credential')
  }
  const filtered = facets.some((d) => filters[d] !== undefined)
  const choose = (dimension: AccountGroup, id: string | null) => {
    if (dimension === 'model') {
      setModel(id)
      return
    }
    setModel(null)
    setOpen(false)
    setFilters({ ...filters, [dimension]: id ?? undefined })
    if (id === null) setGroup(dimension)
    else if (dimension === 'credential' && filters.user === undefined && filters.key === undefined)
      setGroup('user')
    else setGroup('model')
  }
  return (
    <>
      <Collapsible open={!compact || open} onOpenChange={setOpen} className="grid min-w-0 gap-2">
        {compact && (
          <CollapsibleTrigger asChild>
            <Button size="md" variant="outline" className="min-w-0 justify-start">
              <ListFilter />
              <span className="truncate">
                {facets
                  .flatMap((d) =>
                    filters[d] === undefined
                      ? []
                      : [
                          options[d].find((o) => o.id === filters[d])?.label ??
                            t('usagePage.accountCharts.noData'),
                        ],
                  )
                  .join(' · ') || t('usagePage.analysis.filter')}
              </span>
            </Button>
          </CollapsibleTrigger>
        )}
        <CollapsibleContent className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className={`${narrowFilterGridClassName} min-w-0 flex-1`}>
            {facets.map((d) => (
              <AccountPicker
                key={d}
                options={options[d]}
                value={filters[d] ?? null}
                onChange={(id) => choose(d, id)}
                label={t(`usagePage.analysis.${d}`)}
                allLabel={t(`usagePage.analysis.all.${d}`)}
                missingLabel={t('usagePage.accountCharts.noData')}
                searchLabel={t('usagePage.analysis.search')}
                emptyLabel={t('usagePage.analysis.noMatch')}
              />
            ))}
          </div>
          {filtered && (
            <Button size="md" variant="text" onClick={reset}>
              <FilterX />
              {t('usagePage.analysis.clear')}
            </Button>
          )}
        </CollapsibleContent>
      </Collapsible>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          size="md"
          type="single"
          aria-label={t('usagePage.analysis.group')}
          value={group}
          className="max-w-full overflow-x-auto"
          onValueChange={(v) => {
            const next = dimensions.find((d) => d === v)
            if (!next) return
            setGroup(next)
            setModel(null)
            if (filters[next] !== undefined) setFilters({ ...filters, [next]: undefined })
          }}
        >
          {dimensions.map((d) => (
            <ToggleGroupItem key={d} value={d}>
              {t(`usagePage.analysis.${d}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <ToggleGroup
            type="single"
            size="md"
            aria-label={t('usagePage.accountCharts.trendLabel')}
            value={stacked ? 'stacked' : 'lines'}
            onValueChange={(v) => {
              if (v) setStacked(v === 'stacked')
            }}
          >
            <ToggleGroupItem value="stacked">
              {t('usagePage.accountCharts.stacked')}
            </ToggleGroupItem>
            <ToggleGroupItem value="lines">{t('usagePage.accountCharts.lines')}</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            type="single"
            size="md"
            aria-label={t('usagePage.analysis.metric')}
            value={metric}
            onValueChange={(v) => {
              const m = metrics.find((m) => m === v)
              if (m) setMetric(m)
            }}
          >
            {metrics.map((m) => (
              <ToggleGroupItem key={m} value={m}>
                {t(`usagePage.analysis.${m}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <label className="inline-flex items-center gap-2 text-sm font-medium">
            <Switch checked={cumulative} onCheckedChange={setCumulative} />
            {t('usagePage.analysis.cumulative')}
          </label>
        </div>
      </div>
      {metric === 'amount' && pricedRequests < requests && (
        <p role="status" className="text-muted-foreground text-sm">
          {t('usagePage.analysis.partial', { count: requests - pricedRequests })}
        </p>
      )}
      {!requests ? (
        <p className="text-muted-foreground py-16 text-center" role="status">
          {t(filtered ? 'usagePage.analysis.filteredEmpty' : 'usagePage.accountCharts.noData')}
        </p>
      ) : (
        <AccountCharts
          key={group}
          buckets={data.buckets}
          series={series}
          metric={metric}
          stacked={stacked}
          cumulative={cumulative}
          timezone={data.timezone}
          selectedId={group === 'model' && series.some((item) => item.id === model) ? model : null}
          onSelect={(id) => choose(group, id)}
          onZoom={zoom}
        />
      )}
    </>
  )
}

function ConnectedAnalysis() {
  const s = useAccountTrends()
  const { t } = useTranslation()
  const { trends, error } = s
  const unsupported = error?.status === 404 || error?.status === 405
  return (
    <section className="bg-card grid min-w-0 gap-4 rounded-lg border p-3 shadow-sm sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('usagePage.analysis.title')}</h2>
        <AccountTimeControls state={s} />
      </div>
      {error && (
        <div role="alert" className="text-destructive text-sm">
          {unsupported
            ? t('usagePage.analysis.unsupported')
            : error.status === 400
              ? t('usagePage.analysis.rangeError')
              : error.message}
        </div>
      )}
      {trends.isPending && <ObservabilityLoadingState />}
      <UsageBreakdown data={trends.data} zoom={s.zoom} />
    </section>
  )
}

export function AccountAnalysis() {
  const { t } = useTranslation()
  const { checking, connected, capabilityReady, connectedAt, session, capabilities } =
    useManagementSession()
  if (checking || (connected && !capabilityReady)) return <ObservabilityLoadingState />
  if (!connected) return <ObservabilityDisconnectedState copyKey="usagePage" />
  if (!capabilities.usageAccountTrends)
    return (
      <p role="status" className="text-muted-foreground py-12 text-center">
        {t('usagePage.analysis.unsupported')}
      </p>
    )
  return <ConnectedAnalysis key={`${session.baseUrl}:${connectedAt}`} />
}
