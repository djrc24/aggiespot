/** What the colors and pins mean. */
export function MapLegend() {
  return (
    <ul className="pointer-events-none absolute bottom-8 left-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-white/92 px-3 pt-2 pb-1.5 text-[13px] leading-tight font-medium text-body shadow-[0_2px_8px_rgb(10_37_64/0.14)] max-md:top-3 max-md:bottom-auto md:left-4">
      <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-available" aria-hidden />Open</li>
      <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-[#e0474c]" aria-hidden />Taken</li>
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-[2px] bg-[repeating-linear-gradient(135deg,#7d8690_0_2.5px,#c9ced3_2.5px_4px)]" aria-hidden />
        No live data
      </li>
      <li className="flex items-center gap-1.5 max-md:hidden">
        <span className="grid h-[18px] place-items-center rounded-full border border-line bg-white px-1.5 pt-px text-[11px] font-bold text-ink" aria-hidden>24</span>
        Open spaces in a lot
      </li>
    </ul>
  )
}
