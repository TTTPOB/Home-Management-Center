import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { Check, ChevronDown, ChevronUp, CircleHelp, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Dot,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  YAxis,
  usePlotArea,
} from 'recharts'

import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartXAxis } from '@/components/ui/chart'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatCreditAmount, formatUsageAmount } from '@/lib/billing/amount-format'
import { cn } from '@/lib/utils'

import {
  type AccountChartSeries,
  type BucketRange,
  accumulateAccountValues,
  bucketAtFraction,
  groupAccountSeries,
  panBucketRange,
  zoomBucketRange,
} from './account-chart-data'

type Metric = 'amount' | 'requests' | 'tokens'
type AccountChartsProps = {
  buckets: string[]
  series: AccountChartSeries[]
  metric: Metric
  cumulative: boolean
  timezone: string
  selectedId: string | null
  stacked: boolean
  onSelect: (id: string | null) => void
  onZoom: (fromIndex: number, toIndex: number) => void
}

type DisplaySeries = ReturnType<typeof groupAccountSeries>[number] & {
  color: string
  amountUnknown: boolean
}

const colors = [
  'var(--primary)',
  'light-dark(#326db2, #75abec)',
  'light-dark(#9a611b, #dda556)',
  'light-dark(#725f9c, #b29edc)',
  'light-dark(#a04f6d, #da8fac)',
  'light-dark(#4d7438, #a1c480)',
  'light-dark(#087b9a, #67c0db)',
  'light-dark(#9d4d40, #e59785)',
]
const chartConfig = {}
const chartCopy = 'usagePage.accountCharts' as const

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  )
}

function DetailBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-border bg-card text-card-foreground text-meta grid max-w-[min(22rem,75vw)] gap-2 rounded-md border px-3 py-2 shadow-sm">
      <p className="truncate font-medium" title={label}>
        {label}
      </p>
      {children}
    </div>
  )
}

function formatters(locale: string, timezone: string, buckets: string[]) {
  const first = Date.parse(buckets[0] ?? '')
  const last = Date.parse(buckets.at(-1) ?? '')
  const step = Date.parse(buckets[1] ?? '') - first
  const subDay = step <= 60 * 60 * 1000
  const day = new Intl.DateTimeFormat(locale, { timeZone: timezone, dateStyle: 'short' })
  const sameDay = day.format(first) === day.format(last)
  return {
    axis: new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      ...(!subDay || !sameDay ? { month: subDay ? 'numeric' : 'short', day: 'numeric' } : {}),
      ...(subDay ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
    }),
    detail: new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'shortOffset',
    }),
  }
}

function PlotBounds({ bounds }: { bounds: React.RefObject<ReturnType<typeof usePlotArea>> }) {
  const plot = usePlotArea()
  useLayoutEffect(() => {
    bounds.current = plot
  }, [bounds, plot])
  return null
}

function TrendChart({
  buckets,
  display,
  stacked,
  cumulative,
  selectedId,
  timezone,
  onZoom,
  locale,
  formatValue,
  unpriced,
}: Pick<AccountChartsProps, 'buckets' | 'cumulative' | 'selectedId' | 'timezone' | 'onZoom'> & {
  display: DisplaySeries[]
  stacked: boolean
  locale: string
  formatValue: (value: number) => string
  unpriced: string
}) {
  const { t } = useTranslation()
  const Series = stacked ? Area : Line
  const [localRange, setLocalRange] = useState<BucketRange | null>(null)
  const range: BucketRange = localRange ?? [0, buckets.length - 1]
  const wrapper = useRef<HTMLDivElement>(null)
  const bounds = useRef<ReturnType<typeof usePlotArea>>(undefined)
  const gesture = useRef<{ startX: number; start: number; pan: boolean; pointer: number } | null>(
    null,
  )
  const [selection, setSelection] = useState<BucketRange | null>(null)
  const [start, end] = range
  const byDate = useMemo(() => formatters(locale, timezone, buckets), [locale, timezone, buckets])
  const compact = useMemo(
    () => new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 }),
    [locale],
  )
  const values = useMemo(
    () => display.map((item) => (cumulative ? accumulateAccountValues(item.values) : item.values)),
    [display, cumulative],
  )
  const data = useMemo(
    () =>
      buckets.slice(start, end + 1).map((_, offset) => {
        const index = start + offset
        const point: Record<string, number | null> = { index }
        display.forEach((item, seriesIndex) => {
          point[item.key] = values[seriesIndex]?.[index] ?? null
        })
        return point
      }),
    [buckets, start, end, display, values],
  )

  function plotFraction(event: { clientX: number; clientY: number }, requireInside: boolean) {
    const plot = bounds.current
    if (!wrapper.current || !plot || plot.width <= 0) return null
    const rect = wrapper.current.getBoundingClientRect()
    const x = event.clientX - rect.left - plot.x
    const y = event.clientY - rect.top - plot.y
    if (requireInside && (x < 0 || y < 0 || x > plot.width || y > plot.height)) return null
    return x / plot.width
  }

  useEffect(() => {
    const element = wrapper.current
    function handleWheel(event: WheelEvent) {
      if (!event.altKey || event.ctrlKey || !event.deltaY || buckets.length < 3) return
      const fraction = plotFraction(event, true)
      if (fraction === null) return
      event.preventDefault()
      setLocalRange((current) => {
        const next = zoomBucketRange(
          current ?? [0, buckets.length - 1],
          buckets.length,
          fraction,
          event.deltaY,
        )
        return next[0] === 0 && next[1] === buckets.length - 1 ? null : next
      })
    }
    // Native non-passive wheel listener only claims an explicitly modified gesture inside the plot.
    element?.addEventListener('wheel', handleWheel, { passive: false })
    return () => element?.removeEventListener('wheel', handleWheel)
  }, [buckets.length])

  function resetView() {
    setLocalRange(null)
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start">
      <div
        ref={wrapper}
        className="touch-pan-y select-none"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || end <= start) return
          const fraction = plotFraction(event, true)
          if (fraction === null) return
          gesture.current = {
            startX: event.clientX,
            start: bucketAtFraction(range, fraction),
            pan: event.altKey,
            pointer: event.pointerId,
          }
        }}
        onPointerMove={(event) => {
          const current = gesture.current
          if (
            !current ||
            current.pointer !== event.pointerId ||
            Math.abs(event.clientX - current.startX) < 5
          )
            return
          event.currentTarget.setPointerCapture(event.pointerId)
          const fraction = plotFraction(event, false)
          if (!current.pan && fraction !== null)
            setSelection([current.start, bucketAtFraction(range, fraction)])
        }}
        onPointerUp={(event) => {
          const current = gesture.current
          if (!current || current.pointer !== event.pointerId) return
          gesture.current = null
          setSelection(null)
          if (Math.abs(event.clientX - current.startX) < 5) return
          if (current.pan) {
            const width = bounds.current?.width ?? 0
            if (!localRange || width <= 0) return
            setLocalRange(
              panBucketRange(
                range,
                buckets.length,
                Math.round(((current.startX - event.clientX) / width) * (end - start)),
              ),
            )
          } else {
            const fraction = plotFraction(event, false)
            if (fraction === null) return
            const target = bucketAtFraction(range, fraction)
            if (target !== current.start)
              onZoom(Math.min(current.start, target), Math.max(current.start, target))
          }
        }}
        onPointerCancel={() => {
          gesture.current = null
          setSelection(null)
        }}
        onPointerLeave={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) return
          gesture.current = null
          setSelection(null)
        }}
        onDoubleClick={(event) => {
          if (plotFraction(event, true) !== null) resetView()
        }}
      >
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-64 w-full"
          role="group"
          aria-label={t(`${chartCopy}.trendLabel`)}
        >
          <ComposedChart
            accessibilityLayer
            data={data}
            margin={{ top: 12, right: 12, bottom: 4, left: 0 }}
          >
            <PlotBounds bounds={bounds} />
            <CartesianGrid vertical={false} strokeDasharray="3 4" />
            <ChartXAxis
              dataKey="index"
              interval="preserveStartEnd"
              minTickGap={24}
              tickFormatter={(index: number) => byDate.axis.format(new Date(buckets[index]))}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              width={58}
              tickCount={5}
              tickFormatter={(value: number) => compact.format(value)}
            />
            <ChartTooltip
              active={selection ? false : undefined}
              filterNull={false}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 1 }}
              content={({ active, label }) => {
                const index = Number(label)
                if (!active || !buckets[index]) return null
                return (
                  <DetailBox label={byDate.detail.format(new Date(buckets[index]))}>
                    {stacked && display.length > 1 && (
                      <div className="flex justify-between gap-3 border-b pb-1 font-medium tabular-nums">
                        <span>
                          {t(
                            values.some((row) => row[index] === null)
                              ? `${chartCopy}.knownTotal`
                              : `${chartCopy}.total`,
                          )}
                        </span>
                        <span>
                          {values.every((row) => row[index] === null)
                            ? unpriced
                            : formatValue(values.reduce((sum, row) => sum + (row[index] ?? 0), 0))}
                        </span>
                      </div>
                    )}
                    <div className="grid max-h-48 gap-1 overflow-y-auto">
                      {display.map((item, seriesIndex) => {
                        const value = values[seriesIndex]?.[index]
                        return (
                          <div key={item.key} className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2">
                              <Swatch color={item.color} />
                              <span className="truncate" title={item.label}>
                                {item.label}
                              </span>
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {value == null ? unpriced : formatValue(value)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </DetailBox>
                )
              }}
            />
            {display.map((item, seriesIndex) => {
              const selected = item.id !== null && item.id === selectedId
              const opacity = selectedId === null || selected ? 1 : 0.24
              return (
                <Series
                  {...(stacked
                    ? { stackId: 'usage', fill: item.color, fillOpacity: opacity * 0.52 }
                    : {})}
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={selected ? 3 : stacked ? 1.25 : 1.75}
                  strokeOpacity={opacity}
                  strokeDasharray={item.id === null ? '4 3' : undefined}
                  connectNulls={false}
                  dot={({ index, cx, cy }) => {
                    const seriesValues = values[seriesIndex]
                    const bucketIndex = start + index
                    if (cy == null || seriesValues?.[bucketIndex] == null) return null
                    const hasBefore = bucketIndex > start && seriesValues[bucketIndex - 1] != null
                    const hasAfter = bucketIndex < end && seriesValues[bucketIndex + 1] != null
                    return hasBefore || hasAfter ? null : (
                      <Dot cx={cx} cy={cy} r={2.5} fill={item.color} fillOpacity={opacity} />
                    )
                  }}
                  activeDot={{ r: selected ? 5 : 3, strokeWidth: 0, opacity }}
                  isAnimationActive={false}
                />
              )
            })}
            {selection && selection[0] !== selection[1] && (
              <ReferenceArea
                x1={Math.min(...selection)}
                x2={Math.max(...selection)}
                fill="var(--primary)"
                fillOpacity={0.12}
                stroke="var(--primary)"
                strokeOpacity={0.45}
                className="pointer-events-none"
              />
            )}
          </ComposedChart>
        </ChartContainer>
      </div>
      {buckets.length > 1 && (
        <div className="flex justify-end gap-1">
          {localRange && (
            <Button variant="text" size="sm" onClick={resetView}>
              <RotateCcw aria-hidden="true" />
              {t(`${chartCopy}.resetView`)}
            </Button>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="text"
                size="icon-sm"
                aria-label={t(`${chartCopy}.interactionHint`)}
              >
                <CircleHelp aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={4} className="max-w-56">
              {t(`${chartCopy}.interactionHint`)}
            </TooltipContent>
          </Tooltip>
        </div>
      )}
    </div>
  )
}

export function AccountCharts({
  buckets,
  series,
  metric,
  cumulative,
  timezone,
  selectedId,
  onSelect,
  stacked,
  onZoom,
}: AccountChartsProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? i18n.language
  const [expanded, setExpanded] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const legendId = useId()
  const otherLabel = t(`${chartCopy}.other`)
  const unpriced = t(`${chartCopy}.unpriced`)
  const isAmount = metric === 'amount'
  const aggregate = useMemo(() => {
    const missing = new Set(
      series.filter((item) => isAmount && item.values.includes(null)).map((item) => item.id),
    )
    const display = groupAccountSeries(series, buckets.length, expanded, selectedId, otherLabel)
    const displayedIds = new Set(display.map((item) => item.id))
    const items: DisplaySeries[] = display.map((item) => ({
      ...item,
      color: item.rank === -1 ? 'var(--muted-foreground)' : colors[item.rank % colors.length],
      amountUnknown:
        item.id === null ? [...missing].some((id) => !displayedIds.has(id)) : missing.has(item.id),
    }))
    return {
      items,
      hasMissing: missing.size > 0,
      total: series.reduce((sum, item) => sum + item.total, 0),
    }
  }, [series, buckets.length, expanded, selectedId, otherLabel, isAmount])
  const { items, hasMissing, total } = aggregate
  // Keep the original distribution and denominator when magnifying a single trend.
  const focused = focusId === null ? undefined : items.find((item) => item.id === focusId)
  const visible = useMemo(() => (focused ? [focused] : items), [focused, items])
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const compact = useMemo(
    () => new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }),
    [locale],
  )
  const percent = useMemo(
    () => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }),
    [locale],
  )
  const formatValue = (value: number) =>
    isAmount
      ? t('usageLogsPage.kpi.amountValue', { value: formatUsageAmount(value, locale) })
      : number.format(value)
  const formatShare = (value: number) => {
    const ratio = value / total
    return ratio > 0 && ratio < 0.001 ? `<${percent.format(0.001)}` : percent.format(ratio)
  }
  const totalLabel = t(hasMissing ? `${chartCopy}.knownTotal` : `${chartCopy}.total`)
  const centerValue =
    total === 0 && hasMissing
      ? unpriced
      : isAmount && total < 1000
        ? formatCreditAmount(total, locale)
        : compact.format(total)
  const data = useMemo(
    () =>
      items
        .filter((item) => item.total > 0)
        .map((item) => ({
          ...item,
          fill: item.color,
          fillOpacity: selectedId === null || item.id === selectedId ? 1 : 0.24,
          cursor: 'pointer',
        })),
    [items, selectedId],
  )
  const hasDistribution = data.length > 0
  function select(item: DisplaySeries) {
    setFocusId(null)
    if (item.id === null) setExpanded(true)
    else onSelect(item.id === selectedId ? null : item.id)
  }

  if (!buckets.length || !series.length) {
    return (
      <p className="text-meta text-muted-foreground py-12 text-center">
        {t(`${chartCopy}.noData`)}
      </p>
    )
  }

  return (
    <div className="@container space-y-3">
      {focused && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="max-w-full min-w-0"
          onClick={() => setFocusId(null)}
        >
          <Swatch color={focused.color} />
          <span className="truncate">{t(`${chartCopy}.focused`, { name: focused.label })}</span>
          <ZoomOut aria-hidden="true" />
          {t(`${chartCopy}.restoreAll`)}
        </Button>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 @3xl:grid-cols-[minmax(0,1fr)_14rem] @3xl:gap-5">
        <TrendChart
          key={`${buckets[0]}-${buckets.at(-1)}-${buckets.length}`}
          buckets={buckets}
          display={visible}
          stacked={stacked}
          selectedId={focused?.id ?? selectedId}
          cumulative={cumulative}
          timezone={timezone}
          onZoom={onZoom}
          locale={locale}
          formatValue={formatValue}
          unpriced={unpriced}
        />
        <div className="relative mx-auto grid w-full max-w-64 place-items-center @3xl:mt-4 @3xl:self-start">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-52 w-full"
            role="group"
            aria-label={t(`${chartCopy}.distributionLabel`)}
          >
            <PieChart accessibilityLayer>
              <Pie
                data={hasDistribution ? data : [{ total: 1, fill: 'var(--muted)' }]}
                nameKey="label"
                dataKey="total"
                innerRadius={68}
                outerRadius={88}
                paddingAngle={data.length > 1 ? Math.min(2, 40 / data.length) : 0}
                stroke="none"
                isAnimationActive={false}
                onClick={(_entry, index) => {
                  const item = data[index]
                  if (item) select(item)
                }}
              />
              {hasDistribution && (
                <ChartTooltip
                  isAnimationActive={false}
                  wrapperStyle={{ zIndex: 1 }}
                  content={({ active, payload }) => {
                    const item = payload?.[0]?.payload as DisplaySeries | undefined
                    if (!active || !item) return null
                    return (
                      <DetailBox label={item.label}>
                        <div className="flex items-center gap-2 tabular-nums">
                          <Swatch color={item.color} />
                          {formatValue(item.total)}
                          <span className="text-muted-foreground">{formatShare(item.total)}</span>
                        </div>
                      </DetailBox>
                    )
                  }}
                />
              )}
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
            <span className="text-meta text-muted-foreground max-w-28 text-balance">
              {totalLabel}
            </span>
            <span
              className="text-section-title pointer-events-auto max-w-32 truncate tabular-nums"
              title={total === 0 && hasMissing ? unpriced : formatValue(total)}
              aria-hidden={hasDistribution || undefined}
            >
              {centerValue}
            </span>
            {!hasDistribution && (
              <span className="sr-only">{t(`${chartCopy}.noPositiveValues`)}</span>
            )}
            {hasDistribution && <span className="sr-only">{formatValue(total)}</span>}
          </div>
        </div>
      </div>
      <ul
        id={legendId}
        aria-label={t(`${chartCopy}.legendLabel`)}
        className="grid gap-x-4 gap-y-0.5 @xl:grid-cols-2 @4xl:grid-cols-3"
      >
        {items.map((item) => {
          const selected = item.id !== null && item.id === selectedId
          const unknown = item.total === 0 && item.amountUnknown
          const exact = unknown ? unpriced : formatValue(item.total)
          const amount =
            isAmount && !unknown
              ? t('usageLogsPage.kpi.amountValue', {
                  value: formatCreditAmount(item.total, locale),
                })
              : exact
          return (
            <li
              key={item.key}
              className={cn(
                'flex min-w-0 items-center rounded-md',
                focused === item && 'bg-accent',
              )}
            >
              <Button
                type="button"
                variant="text"
                size="md"
                className={cn(
                  'min-w-0 flex-1 justify-start gap-2',
                  selected && 'bg-accent text-accent-foreground',
                )}
                aria-pressed={item.id !== null ? selected : undefined}
                aria-expanded={item.id === null ? false : undefined}
                aria-controls={item.id === null ? legendId : undefined}
                title={item.label}
                onClick={() => select(item)}
              >
                {selected ? <Check aria-hidden="true" /> : <Swatch color={item.color} />}
                <span className="text-foreground min-w-0 flex-1 truncate text-left">
                  {item.label}
                </span>
                <span
                  className="text-foreground max-w-[45%] min-w-0 truncate tabular-nums"
                  title={exact}
                >
                  {amount}
                </span>
                {total > 0 && (item.total > 0 || !item.amountUnknown) && (
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {formatShare(item.total)}
                  </span>
                )}
              </Button>
              {item.id !== null && items.length > 1 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      size="icon-md"
                      variant={focused === item ? 'secondary' : 'text'}
                      aria-label={t(`${chartCopy}.focus`, { name: item.label })}
                      aria-pressed={focused === item}
                      onClick={() => setFocusId(focused === item ? null : item.id)}
                    >
                      {focused === item ? (
                        <ZoomOut aria-hidden="true" />
                      ) : (
                        <ZoomIn aria-hidden="true" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {focused === item
                      ? t(`${chartCopy}.restoreAll`)
                      : t(`${chartCopy}.focus`, { name: item.label })}
                  </TooltipContent>
                </Tooltip>
              )}
            </li>
          )
        })}
      </ul>
      {series.length > 6 && (
        <Button
          type="button"
          variant="text"
          size="sm"
          aria-expanded={expanded}
          aria-controls={legendId}
          onClick={() => {
            setFocusId(null)
            setExpanded(!expanded)
          }}
        >
          {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
          {expanded
            ? t(`${chartCopy}.showTop`)
            : t(`${chartCopy}.showAll`, { count: series.length })}
        </Button>
      )}
    </div>
  )
}
