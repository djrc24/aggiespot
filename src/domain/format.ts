const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })

// Keeps "12:42" and "PM" on the same line.
const unbroken = (text: string) => text.replace(/\s/g, '\u00a0')

/** 12:42 PM */
export const formatTime = (ms: number) => unbroken(time.format(ms))
/** 12:42:08 PM */
export const formatClock = (ms: number) => unbroken(clock.format(ms))
/** 0.713 becomes 71% */
export const formatPercent = (share: number) => `${Math.round(share * 100)}%`
/** 49.6 µT */
export const formatField = (ut: number) => `${ut.toFixed(1)} µT`
/** +18.2 µT, with a true minus sign */
export const formatChange = (ut: number) => `${ut < 0 ? '−' : '+'}${Math.abs(ut).toFixed(1)} µT`
/** 4,447 */
export const formatCount = (n: number) => n.toLocaleString('en-US')
/** "1 space", "93 spaces" */
export const plural = (n: number, word: string) => `${formatCount(n)} ${word}${n === 1 ? '' : 's'}`
