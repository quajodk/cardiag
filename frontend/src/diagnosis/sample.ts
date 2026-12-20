import type { ScannedCode } from './analyze'

/**
 * The codes CarDiag read from the 2015 Corolla on 20 December 2026, so the
 * fault map can be explored away from the car.
 */
export const SAMPLE_SCAN: ScannedCode[] = [
  { code: 'P0031', status: 'stored' },
  { code: 'P0037', status: 'stored' },
  { code: 'P0102', status: 'stored' },
  { code: 'P0113', status: 'stored' },
  { code: 'P0500', status: 'stored' },
  { code: 'P0031', status: 'pending' },
  { code: 'P0037', status: 'pending' },
  { code: 'P0500', status: 'pending' },
  { code: 'P2237', status: 'pending' },
  { code: 'P0037', status: 'permanent' },
  { code: 'P0113', status: 'permanent' },
  { code: 'P0138', status: 'permanent' },
  { code: 'P0500', status: 'permanent' },
]

export const SAMPLE_LABEL = 'Codes from the 20 Dec 2026 scan'
