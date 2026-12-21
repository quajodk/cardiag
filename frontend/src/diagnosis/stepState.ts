import type { RepairStep } from './knowledge'
import type { PartId } from './parts'

/** How the car stands just before a repair step: what earlier steps changed. */
export interface RigState {
  unplugged: PartId[]
  replaced: PartId[]
  cleared: boolean
}

/**
 * Replays steps 0 to index−1, so any step can be shown on its own with the
 * car as the earlier steps left it: plugs still apart, parts already swapped.
 */
export function stateBefore(steps: RepairStep[], index: number): RigState {
  const unplugged = new Set<PartId>()
  const replaced = new Set<PartId>()
  let cleared = false
  for (const s of steps.slice(0, Math.max(0, index))) {
    switch (s.action) {
      case 'unplug':
        unplugged.add(s.target)
        break
      case 'reconnect':
        unplugged.delete(s.target)
        break
      case 'replace':
        replaced.add(s.target)
        break
      case 'clear-codes':
        cleared = true
        break
    }
  }
  return { unplugged: [...unplugged], replaced: [...replaced], cleared }
}
