import { useState } from 'react'

import { ArrowLeft, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DateTimeRangePicker } from '@/components/shared/date-time-range-picker'
import { fieldClassName, filterRowClassName } from '@/components/shared/form-layout'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { AccountPicker } from './account-picker'
import { type Preset, dateInput, parseInput, recentRange, windowRange } from './account-range'
import type { useAccountTrends } from './use-account-trends'

type State = ReturnType<typeof useAccountTrends>
const intervals = ['auto', 'minute', 'hour', 'day', 'week'] as const
const zones = Array.from(
  new Set([
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    'UTC',
    'Asia/Shanghai',
    ...(Intl.supportedValuesOf?.('timeZone') ?? []),
  ]),
).map((id) => ({ id, label: id }))

function TimeOptions({ state: s }: { state: State }) {
  const { t } = useTranslation()
  const [previous, setPrevious] = useState(s.range.cycle?.previous ?? 0)
  const windows =
    s.windows.data?.windows.filter(
      (w) =>
        w.scope === 'account' &&
        [18000, 604800].includes(w.windowSeconds ?? 0) &&
        windowRange(s.reference, w, previous),
    ) ?? []
  return (
    <PopoverContent
      align="end"
      className="grid max-h-[min(80dvh,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw-1.5rem))] gap-4 overflow-y-auto"
    >
      <label className={fieldClassName}>
        <span>{t('usagePage.analysis.interval')}</span>
        <Select value={s.interval} onValueChange={s.setInterval}>
          <SelectTrigger size="md">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {intervals.map((value) => (
              <SelectItem value={value} key={value}>
                {t(`usagePage.analysis.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <div className={fieldClassName}>
        <span>{t('usagePage.analysis.zone')}</span>
        <AccountPicker
          options={zones}
          value={s.zone}
          onChange={(v) => s.setZone(v ?? Intl.DateTimeFormat().resolvedOptions().timeZone)}
          label={t('usagePage.analysis.zone')}
          allLabel={t('usagePage.analysis.local')}
          searchLabel={t('usagePage.analysis.search')}
          emptyLabel={t('usagePage.analysis.noMatch')}
        />
      </div>
      {s.capabilities.quotaSnapshots && s.capabilities.quotaSnapshotDetails && (
        <div className="grid gap-2 border-t pt-3">
          <h3 className="font-medium">{t('usagePage.analysis.cycles')}</h3>
          <p className="text-muted-foreground text-sm">{t('usagePage.analysis.cycleHint')}</p>
          <AccountPicker
            value={s.reference || null}
            options={(s.references.data?.items ?? [])
              .filter((r) => r.windowCount > 0)
              .map((r) => ({ id: r.id, label: r.name }))}
            onChange={(v) => s.setReference(v ?? '')}
            label={t('usagePage.analysis.reference')}
            allLabel={t('usagePage.analysis.reference')}
            searchLabel={t('usagePage.analysis.search')}
            emptyLabel={t('usagePage.analysis.noMatch')}
          />
          {s.reference && (
            <Select value={String(previous)} onValueChange={(v) => setPrevious(Number(v))}>
              <SelectTrigger size="md" aria-label={t('usagePage.analysis.cycles')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[0, 1, 2, 3].map((n) => (
                  <SelectItem value={String(n)} key={n}>
                    {n
                      ? t('usagePage.analysis.previous', { count: n })
                      : t('usagePage.analysis.current')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {s.references.isError || (s.reference && !s.windows.isFetching && !windows.length) ? (
            <p role="status">{t('usagePage.analysis.noWindow')}</p>
          ) : null}
          {s.windows.isFetching || s.references.isFetching ? (
            <RefreshCw
              aria-label={t('usagePage.analysis.refresh')}
              className="size-4 animate-spin"
            />
          ) : null}
          <div className={filterRowClassName}>
            {windows.map((w) => (
              <Button
                variant="outline"
                size="md"
                key={w.id}
                onClick={() => {
                  const range = windowRange(s.reference, w, previous)
                  if (range) s.apply(range)
                }}
              >
                {w.windowSeconds === 18000
                  ? t('usagePage.analysis.five')
                  : t('usagePage.analysis.seven')}
              </Button>
            ))}
          </div>
        </div>
      )}
    </PopoverContent>
  )
}

export function AccountTimeControls({ state: s }: { state: State }) {
  const { t } = useTranslation()
  const { range, zone } = s
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 sm:flex-initial">
        <DateTimeRangePicker<Preset>
          precision="datetime"
          from={dateInput(range.from, zone)}
          to={dateInput(range.to, zone)}
          timeZone={zone}
          preset={range.preset ?? 'custom'}
          presets={(['6h', '24h', '7d', '30d', '90d'] as const).map((value) => ({
            value,
            label:
              value === '6h'
                ? t('usagePage.analysis.six')
                : t(`usageLogsPage.filters.ranges.last${value}`),
          }))}
          onPresetChange={(v) => s.apply(recentRange(v))}
          onChange={(input) => {
            if (!input.from && !input.to) {
              s.apply(recentRange('24h'))
              return
            }
            const from = parseInput(input.from, zone),
              to = parseInput(input.to, zone)
            if (!(from < to)) {
              toast.error(t('dateRangePicker.invalidRange'))
              return
            }
            s.apply({ from, to })
          }}
        />
      </div>
      <Popover open={s.advanced} onOpenChange={s.setAdvanced}>
        <PopoverTrigger asChild>
          <Button
            size="icon-md"
            variant={s.interval === 'auto' && !range.cycle ? 'outline' : 'secondary'}
            title={t('usagePage.analysis.options')}
            aria-label={t('usagePage.analysis.options')}
          >
            <SlidersHorizontal />
          </Button>
        </PopoverTrigger>
        <TimeOptions state={s} />
      </Popover>
      {s.zoomed && (
        <>
          <Button
            size="icon-md"
            variant="outline"
            title={t('usagePage.analysis.back')}
            aria-label={t('usagePage.analysis.back')}
            onClick={s.back}
          >
            <ArrowLeft />
          </Button>
          <Button
            size="icon-md"
            variant="outline"
            title={t('usagePage.analysis.restore')}
            aria-label={t('usagePage.analysis.restore')}
            onClick={s.restore}
          >
            <RotateCcw />
          </Button>
        </>
      )}
      <Button
        size="icon-md"
        variant="outline"
        disabled={s.trends.isFetching}
        title={t('usagePage.analysis.refresh')}
        aria-label={t('usagePage.analysis.refresh')}
        onClick={() => void s.refresh()}
      >
        <RefreshCw className={s.trends.isFetching ? 'animate-spin' : undefined} />
      </Button>
    </div>
  )
}
