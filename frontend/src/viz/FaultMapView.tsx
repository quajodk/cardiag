import React, { useEffect, useRef } from 'react'
import type { Analysis } from '../diagnosis/analyze'
import type { RepairStep } from '../diagnosis/knowledge'
import { FaultScene, type SceneEvents, type Selection } from './scene/FaultScene'

interface Props extends SceneEvents {
  analysis: Analysis
  selection: Selection
  showBody: boolean
  allWiring: boolean
  /** The repair step being acted out, if any. */
  plan: { steps: RepairStep[]; index: number } | null
  /** Height of any overlay covering the bottom of the view, in pixels. */
  bottomInset?: number
  onReady?(scene: FaultScene | null): void
}

/** The 3D car. Owns a FaultScene for as long as it is mounted. */
export default function FaultMapView({ analysis, selection, showBody, allWiring, plan, bottomInset = 0, onReady, ...events }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<FaultScene | null>(null)
  const latest = useRef(events)
  latest.current = events

  useEffect(() => {
    const s = new FaultScene(host.current!, {
      onCodeClick: (c) => latest.current.onCodeClick?.(c),
      onPartClick: (p) => latest.current.onPartClick?.(p),
      onStepLoop: (n) => latest.current.onStepLoop?.(n),
    })
    scene.current = s
    onReady?.(s)
    return () => {
      onReady?.(null)
      scene.current = null
      s.dispose()
    }
    // The scene is built once; later prop changes are pushed into it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => scene.current?.setAnalysis(analysis), [analysis])
  useEffect(() => scene.current?.setSelection(selection), [selection.code, selection.part])
  useEffect(() => scene.current?.setShowBody(showBody), [showBody])
  useEffect(() => scene.current?.setAllWiring(allWiring), [allWiring])
  useEffect(() => scene.current?.setBottomInset(bottomInset), [bottomInset])
  useEffect(() => {
    if (!scene.current) return
    if (plan) scene.current.playStep(plan.steps, plan.index)
    else scene.current.stopPlan()
  }, [plan?.steps, plan?.index])

  return <div ref={host} className="absolute inset-0 overflow-hidden" />
}
