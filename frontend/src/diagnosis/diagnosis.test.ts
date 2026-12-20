import { describe, expect, it } from 'vitest'
import { analyze } from './analyze'
import { CIRCUITS } from './circuits'
import { ACTIONS, CODES, SHARED_PLANS } from './knowledge'
import { CONNECTOR_OF, PARTS, PART_IDS } from './parts'
import { SAMPLE_SCAN } from './sample'
import { stateBefore } from './stepState'

describe('repair library', () => {
  const partIds = new Set<string>(PART_IDS)

  it('places every part', () => {
    for (const id of PART_IDS) {
      expect(PARTS[id], id).toBeDefined()
      expect(PARTS[id].id).toBe(id)
    }
  })

  it('wires circuits between known parts', () => {
    for (const c of Object.values(CIRCUITS)) {
      expect(c.nodes.length, c.id).toBeGreaterThanOrEqual(2)
      for (const n of c.nodes) expect(partIds.has(n), `${c.id}: ${n}`).toBe(true)
    }
  })

  it('points every code, suspect and step at known parts', () => {
    for (const info of Object.values(CODES)) {
      expect(partIds.has(info.location), info.code).toBe(true)
      for (const c of info.circuits) expect(CIRCUITS[c], `${info.code}: ${c}`).toBeDefined()
      for (const s of info.suspects) expect(partIds.has(s.part), `${info.code}: ${s.part}`).toBe(true)
      for (const s of info.steps) {
        expect(partIds.has(s.target), `${info.code}: ${s.title}`).toBe(true)
        if (s.target2) expect(partIds.has(s.target2), `${info.code}: ${s.title}`).toBe(true)
        expect(ACTIONS).toContain(s.action)
      }
    }
  })

  it('shares out each code’s blame without going over 100%', () => {
    for (const info of Object.values(CODES)) {
      const total = info.suspects.reduce((sum, s) => sum + s.weight, 0)
      expect(total, info.code).toBeGreaterThan(0.8)
      expect(total, info.code).toBeLessThanOrEqual(1.0001)
    }
  })

  it('reconnects every plug a repair unplugs', () => {
    for (const info of Object.values(CODES)) {
      expect(stateBefore(info.steps, info.steps.length).unplugged, info.code).toEqual([])
    }
  })

  it('tests at the plug that belongs to the part', () => {
    for (const [sensor, plug] of Object.entries(CONNECTOR_OF)) {
      expect(partIds.has(sensor)).toBe(true)
      expect(partIds.has(plug!)).toBe(true)
    }
  })

  it('covers every code from the example scan', () => {
    for (const s of SAMPLE_SCAN) expect(CODES[s.code], s.code).toBeDefined()
  })
})

describe('analyze', () => {
  const a = analyze(SAMPLE_SCAN)

  it('merges a code reported more than once', () => {
    expect(a.faults.map((f) => f.code).sort()).toEqual(['P0031', 'P0037', 'P0102', 'P0113', 'P0138', 'P0500', 'P2237'])
    const p0500 = a.faults.find((f) => f.code === 'P0500')!
    expect(p0500.statuses.sort()).toEqual(['pending', 'permanent', 'stored'])
  })

  it('treats a permanent-only code as not active', () => {
    expect(a.faults.find((f) => f.code === 'P0138')!.active).toBe(false)
    expect(a.faults.filter((f) => f.active)).toHaveLength(6)
    // Active codes come first.
    expect(a.faults[a.faults.length - 1].code).toBe('P0138')
  })

  it('groups codes by where they show on the car', () => {
    const where = Object.fromEntries(a.locations.map((l) => [l.part, l.faults.map((f) => f.code).sort()]))
    expect(where).toEqual({
      af_sensor: ['P0031', 'P2237'],
      o2_sensor: ['P0037', 'P0138'],
      maf: ['P0102', 'P0113'],
      abs_ecu: ['P0500'],
    })
  })

  it('finds the fuse that feeds three of the fault locations', () => {
    expect(a.commonLink?.part).toBe('efi_no2_fuse')
    expect(a.commonLink?.locations.sort()).toEqual(['af_sensor', 'maf', 'o2_sensor'])
    expect(a.commonLink?.codes.sort()).toEqual(['P0031', 'P0037', 'P0102'])
    expect(a.commonLinkPlan.length).toBeGreaterThan(0)
    expect(a.commonLinkPlan[0].target).toBe('efi_no2_fuse')
  })

  it('does not call the engine computer a shared cause', () => {
    const ecm = a.suspects.find((s) => s.part === 'ecm')!
    expect(ecm.codes).toHaveLength(7)
    expect(ecm.locations).toEqual([])
  })

  it('ranks the connectors the codes share near the top', () => {
    const top = a.suspects.slice(0, 3).map((s) => s.part)
    expect(top).toContain('maf_connector')
    expect(top).toContain('af_connector')
  })

  it('collects the circuits involved', () => {
    expect(a.circuits).toContain('af_heater')
    expect(a.circuits).toContain('speed_signal')
    // P0138 is permanent-only, so its circuit is involved but not active.
    expect(a.circuits).toContain('o2_signal')
    expect(a.activeCircuits).not.toContain('o2_signal')
  })

  it('places a code outside the library by its system letter', () => {
    const b = analyze([
      { code: 'c1234', status: 'stored' },
      { code: 'P0420', status: 'pending' },
    ])
    expect(b.faults.map((f) => [f.code, f.info, f.location])).toEqual([
      ['C1234', null, 'abs_ecu'],
      ['P0420', null, 'engine'],
    ])
    expect(b.suspects).toEqual([])
    expect(b.commonLink).toBeNull()
  })

  it('titles a code outside the library from the code database', () => {
    const b = analyze([{ code: 'P0420', status: 'stored', description: 'Catalyst efficiency below threshold' }])
    expect(b.faults[0].title).toBe('Catalyst efficiency below threshold')
    expect(analyze([{ code: 'P0420', status: 'stored', description: ' ' }]).faults[0].title).toBe('Not in the repair library yet')
  })

  it('handles no codes', () => {
    const b = analyze([])
    expect(b.faults).toEqual([])
    expect(b.locations).toEqual([])
    expect(b.commonLink).toBeNull()
  })
})

describe('stateBefore', () => {
  const steps = CODES.P0031.steps

  it('starts with nothing changed', () => {
    expect(stateBefore(steps, 0)).toEqual({ unplugged: [], replaced: [], cleared: false })
  })

  it('keeps the plug apart until it is reconnected', () => {
    const unplug = steps.findIndex((s) => s.action === 'unplug')
    const reconnect = steps.findIndex((s) => s.action === 'reconnect')
    expect(stateBefore(steps, unplug).unplugged).toEqual([])
    expect(stateBefore(steps, unplug + 1).unplugged).toEqual(['af_connector'])
    expect(stateBefore(steps, reconnect).unplugged).toEqual(['af_connector'])
    expect(stateBefore(steps, reconnect + 1).unplugged).toEqual([])
  })

  it('remembers replaced parts and cleared codes', () => {
    const end = stateBefore(steps, steps.length)
    expect(end.replaced).toEqual(['af_sensor'])
    expect(end.cleared).toBe(true)
  })

  it('shares one plan for the fuse and the relay', () => {
    expect(SHARED_PLANS.efi_main_relay).toBe(SHARED_PLANS.efi_no2_fuse)
  })
})
