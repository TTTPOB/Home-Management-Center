import { useState } from 'react'

import { Command } from 'cmdk'
import { Check, ChevronsUpDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { controlStepClassNames } from '@/components/ui/control-size'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

type AccountPickerProps = {
  options: { id: string; label: string }[]
  value: string | null
  onChange: (id: string | null) => void
  label: string
  allLabel: string
  searchLabel: string
  missingLabel?: string
  emptyLabel: string
}

export function AccountPicker({
  options,
  value,
  onChange,
  label,
  allLabel,
  searchLabel,
  emptyLabel,
  missingLabel,
}: AccountPickerProps) {
  const [open, setOpen] = useState(false)
  const selectedLabel =
    options.find((option) => option.id === value)?.label ??
    (value === null ? allLabel : (missingLabel ?? allLabel))
  const choose = (id: string | null) => {
    onChange(id)
    setOpen(false)
  }
  const choices = [{ id: null, label: allLabel }, ...options]

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="md"
          variant="outline"
          className="w-full min-w-0 justify-between"
          aria-label={`${label}: ${selectedLabel}`}
          title={`${label}: ${selectedLabel}`}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronsUpDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={label}
        className="w-[max(15rem,var(--radix-popover-trigger-width))] max-w-(--radix-popover-content-available-width) p-2"
      >
        <Command
          label={searchLabel}
          loop
          filter={(_, search, keywords) =>
            keywords?.some((word) =>
              word.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
            )
              ? 1
              : 0
          }
        >
          <Command.Input asChild placeholder={searchLabel}>
            <Input size="md" />
          </Command.Input>
          <Command.List
            label={label}
            className="mt-2 max-h-[min(40dvh,calc(var(--radix-popover-content-available-height)_-_4rem))] overflow-y-auto"
          >
            <Command.Empty className="text-muted-foreground text-meta px-2 py-1">
              {emptyLabel}
            </Command.Empty>
            {choices.map((choice) => {
              const itemValue = choice.id === null ? 'all' : `account:${choice.id}`
              return (
                <Command.Item
                  key={itemValue}
                  value={itemValue}
                  keywords={[choice.label]}
                  className={cn(
                    controlStepClassNames.md,
                    'aria-selected:bg-accent aria-selected:text-accent-foreground flex cursor-pointer items-center justify-between',
                  )}
                  onSelect={() => choose(choice.id)}
                >
                  <span className="truncate" title={choice.label}>
                    {choice.label}
                  </span>
                  {value === choice.id && <Check className="shrink-0" aria-hidden="true" />}
                </Command.Item>
              )
            })}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
