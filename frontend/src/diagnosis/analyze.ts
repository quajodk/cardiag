import { CIRCUITS, type CircuitId } from './circuits'
import { CODES, SHARED_PLANS, type CodeInfo, type RepairStep } from './knowledge'
import type { PartId } from './parts'

export type DTCStatus = 'stored' | 'pending' | 'permanent'

/** The fields of a scanned code the analysis needs. */
export interface ScannedCode {
  code: string
  status: DTCStatus
  /** The code's meaning from CarDiag's code database, used when the repair library lacks it. */
  description?: string
}

export interface Fault {
  code: string
  statuses: DTCStatus[]
  /** Stored or pending: the fault was seen recently. Permanent-only codes are not active. */
  active: boolean
  /** null when the code isn't in the repair library. */
  info: CodeInfo | null
  title: string
  location: PartId
}

/** One place on the car where faults show, with the codes that point at it. */
export interface FaultLocation {
  part: PartId
  faults: Fault[]
  active: boolean
}

export interface Suspect {
  part: PartId
  score: number
  /** Codes this part could explain. */
  codes: string[]
  /** Fault locations where this part carries a real share of the blame (see LINK_SHARE). */
  locations: PartId[]
  reasons: string[]
}

export interface Analysis {
  faults: Fault[]
  locations: FaultLocation[]
  /** Parts that could cause the faults, most likely first. */
  suspects: Suspect[]
  /**
   * A part that two or more fault locations share, such as one fuse feeding
   * several sensors. Check it first: one repair could clear several codes.
   */
  commonLink: Suspect | null
  commonLinkPlan: RepairStep[]
  /** Circuits involved in any fault, and in an active fault. */
  circuits: CircuitId[]
  activeCircuits: CircuitId[]
}

/** Weight of a permanent-only code: confirmed before, but not seen recently. */
const PERMANENT_ONLY = 0.6

/**
 * A part counts towards a fault location only if it carries at least this
 * share of the blame there. It keeps rare causes, such as the engine computer,
 * from looking like a shared cause just because every code lists them.
 */
const LINK_SHARE = 0.1

/** Where a code outside the library shows, by its system letter. */
function fallbackLocation(code: string): PartId {
  switch (code[0]) {
    case 'C':
      return 'abs_ecu'
    case 'B':
      return 'cluster'
    case 'U':
      return 'ecm'
    default:
      return 'engine'
  }
}

export function analyze(scanned: ScannedCode[]): Analysis {
  // One fault per code, carrying every status it was reported with.
  const byCode = new Map<string, Fault>()
  for (const s of scanned) {
    const code = s.code.trim().toUpperCase()
    let f = byCode.get(code)
    if (!f) {
      const info = CODES[code] ?? null
      f = {
        code,
        statuses: [],
        active: false,
        info,
        title: info?.title ?? (s.description?.trim() || 'Not in the repair library yet'),
        location: info?.location ?? fallbackLocation(code),
      }
      byCode.set(code, f)
    }
    if (!f.statuses.includes(s.status)) f.statuses.push(s.status)
    if (s.status !== 'permanent') f.active = true
  }
  const faults = [...byCode.values()].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.code.localeCompare(b.code),
  )

  const locMap = new Map<PartId, FaultLocation>()
  for (const f of faults) {
    const loc = locMap.get(f.location) ?? { part: f.location, faults: [], active: false }
    loc.faults.push(f)
    loc.active ||= f.active
    locMap.set(f.location, loc)
  }
  const locations = [...locMap.values()].sort(
    (a, b) => Number(b.active) - Number(a.active) || b.faults.length - a.faults.length,
  )

  // Each code shares out its blame; parts that several codes blame add up.
  const sus = new Map<PartId, Suspect>()
  for (const f of faults) {
    if (!f.info) continue
    const w = f.active ? 1 : PERMANENT_ONLY
    for (const s of f.info.suspects) {
      const e = sus.get(s.part) ?? { part: s.part, score: 0, codes: [], locations: [], reasons: [] }
      e.score += s.weight * w
      if (!e.codes.includes(f.code)) e.codes.push(f.code)
      if (s.weight * w >= LINK_SHARE && !e.locations.includes(f.location)) e.locations.push(f.location)
      if (!e.reasons.includes(s.why)) e.reasons.push(s.why)
      sus.set(s.part, e)
    }
  }
  const suspects = [...sus.values()]
    .map((s) => ({ ...s, score: Math.round(s.score * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score || b.codes.length - a.codes.length)

  // The shared cause is the part that explains the most separate places.
  const commonLink =
    suspects
      .filter((s) => s.locations.length >= 2)
      .sort((a, b) => b.locations.length - a.locations.length || b.score - a.score)[0] ?? null

  const circuits = new Set<CircuitId>()
  const activeCircuits = new Set<CircuitId>()
  for (const f of faults) {
    for (const c of f.info?.circuits ?? []) {
      circuits.add(c)
      if (f.active) activeCircuits.add(c)
    }
  }

  return {
    faults,
    locations,
    suspects,
    commonLink,
    commonLinkPlan: commonLink ? SHARED_PLANS[commonLink.part] ?? [] : [],
    circuits: [...circuits].filter((c) => c in CIRCUITS),
    activeCircuits: [...activeCircuits],
  }
}
