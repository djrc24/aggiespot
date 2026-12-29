import type { ReactNode } from 'react'

interface StatProps {
  label: string
  value: string | number
  mark?: ReactNode
  note?: ReactNode
  size?: 'hero' | 'large' | 'small'
}

const VALUE_SIZE = {
  hero: 'text-[72px] leading-[0.9] font-extrabold tracking-[-0.03em]',
  large: 'text-[34px] leading-none whitespace-nowrap sm:text-[38px] font-bold tracking-[-0.02em]',
  small: 'text-2xl leading-none font-bold tracking-[-0.01em]',
}

export function Stat({ label, value, mark, note, size = 'large' }: StatProps) {
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <div className="flex items-center gap-2 text-[15px] font-medium text-body">
        {mark && <span className={size === 'large' ? 'flex md:max-lg:hidden' : 'flex'}>{mark}</span>}
        {label}
      </div>
      <div className={`mt-2 text-ink tabular-nums ${VALUE_SIZE[size]}`}>
        {value}
      </div>
      {note && <div className="mt-1 text-sm text-muted">{note}</div>}
    </div>
  )
}
