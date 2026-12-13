import { type ReactNode, createContext, useContext, useState } from 'react'

import { useQuery } from '@tanstack/react-query'

import { ChevronsUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useManagementSession } from '@/features/observability/use-management-session'
import {
  type ClientKeyNames,
  clientKeyLabel,
  indexClientKeys,
  resolveClientKeySearch,
} from '@/features/usage-observability/client-key-names'
import { fetchAccessKeysSnapshot, toAccessKeyApiError } from '@/lib/api/management/access-keys'

const NamesContext = createContext<ClientKeyNames>(new Map())

export function ClientKeyNamesProvider({ children }: { children: ReactNode }) {
  const { session, connected, connectedAt, capabilityReady } = useManagementSession()
  const { data } = useQuery({
    // A child of the access workbench key so edits invalidate this projection too.
    queryKey: ['management-access-keys', session.baseUrl, connectedAt, 'names'],
    enabled: connected && capabilityReady && Boolean(session.managementKey),
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      try {
        return indexClientKeys((await fetchAccessKeysSnapshot(session)).resources)
      } catch (error) {
        throw toAccessKeyApiError(error)
      }
    },
  })
  return <NamesContext value={data ?? new Map()}>{children}</NamesContext>
}

export function useClientKeyNames() {
  return useContext(NamesContext)
}

export function ClientKeyFilter({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const names = useClientKeyNames()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  if (!names.size && !value) return null
  const all = t('usageLogsPage.keyFilter.all')
  const effectiveKey = resolveClientKeySearch(names, value)
  const selected = /^api-key-([1-9]\d*)$/.exec(effectiveKey)
  const title = selected
    ? clientKeyLabel(names, Number(selected[1]), value)
    : value
      ? t('usageLogsPage.detail.fields.clientKey')
      : all
  const choose = (key: string) => {
    if (value !== key) onChange(key)
    setOpen(false)
  }
  const options = open
    ? Array.from(names.keys()).filter((id) =>
        clientKeyLabel(names, id)?.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : []
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setSearch('')
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="md"
          variant="outline"
          disabled={disabled}
          className="min-w-0 justify-between"
          title={title ?? undefined}
        >
          <span className="truncate">{title}</span>
          <ChevronsUpDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[90vw] p-2">
        <Input
          size="md"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('usageLogsPage.keyFilter.search')}
          aria-label={t('usageLogsPage.keyFilter.search')}
        />
        <div className="mt-2 max-h-[40dvh] overflow-y-auto">
          <Button
            size="md"
            variant="ghost"
            className="w-full justify-start"
            onClick={() => choose('')}
          >
            {all}
          </Button>
          {options.map((id) => {
            const key = `api-key-${id}`
            const name = names.get(id)
            return (
              <Button
                key={id}
                size="md"
                variant="ghost"
                aria-pressed={key === effectiveKey}
                className="w-full justify-start"
                onClick={() => choose(key)}
              >
                {name && (
                  <span className="truncate" title={name}>
                    {name}
                  </span>
                )}
                <span className="shrink-0">{key}</span>
              </Button>
            )
          })}
          {!options.length && (
            <p className="text-muted-foreground p-2 text-sm">
              {t('usageLogsPage.keyFilter.empty')}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
