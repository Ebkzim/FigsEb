import { useSyncExternalStore } from 'react'
import type { PreviewClock } from '../lib/clock'

export function useSounding(clock: PreviewClock): boolean {
  return useSyncExternalStore(
    (listener) => clock.subscribe(listener),
    () => clock.sounding,
    () => false,
  )
}
