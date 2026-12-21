import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Info,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react'
import { analyze, type DTCStatus, type Fault } from '../diagnosis/analyze'
import type { RepairStep } from '../diagnosis/knowledge'
import { PARTS, type PartId } from '../diagnosis/parts'
import { SAMPLE_LABEL, SAMPLE_SCAN } from '../diagnosis/sample'
import { useDTCStore } from '../store/dtc'
import FaultMapView from '../viz/FaultMapView'
import type { FaultScene } from '../viz/scene/FaultScene'

interface Plan {
  title: string
  steps: RepairStep[]
  code: string | null
  part: PartId | null
}

type Source = 'scan' | 'example' | 'healthy'

const STATUS_STYLE: Record<DTCStatus, string> = {
  stored: 'bg-red-500/15 text-red-300 border-red-500/30',
  pending: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  permanent: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
}

const ACTION_LABEL: Record<RepairStep['action'], string> = {
  locate: 'Find it',
  inspect: 'Inspect',
  'check-fuse': 'Check fuse',
  unplug: 'Unplug',
  reconnect: 'Reconnect',
  'measure-voltage': 'Measure voltage',
  'measure-resistance': 'Measure resistance',
  continuity: 'Continuity',
  'jumper-test': 'Jumper test',
  wiggle: 'Wiggle test',
  replace: 'Replace',
  'scan-abs': 'Scan ABS',
  'clear-codes': 'Clear codes',
  'test-drive': 'Drive',
}

export default function FaultMapPage() {
  const { dtcs, lastScanTime } = useDTCStore()
  const [preferExample, setPreferExample] = useState(false)
  const source: Source = dtcs.length > 0 && !preferExample ? 'scan' : lastScanTime && !preferExample ? 'healthy' : 'example'

  const analysis = useMemo(() => {
    if (source === 'scan') return analyze(dtcs.map((d) => ({ code: d.code, status: d.status, description: d.description })))
    if (source === 'example') return analyze(SAMPLE_SCAN)
    return analyze([])
  }, [source, dtcs])

  const [code, setCode] = useState<string | null>(null)
  const [part, setPart] = useState<PartId | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [showBody, setShowBody] = useState(true)
  const [allWiring, setAllWiring] = useState(false)
  const scene = useRef<FaultScene | null>(null)

  const selected = code ? analysis.faults.find((f) => f.code === code) ?? null : null

  // A new set of codes starts from a clean view.
  useEffect(() => {
    setCode(null)
    setPart(null)
    setPlan(null)
    scene.current?.focusOverview()
  }, [analysis])

  const selectCode = useCallback(
    (c: string) => {
      const f = analysis.faults.find((x) => x.code === c)
      if (!f) return
      setPlan(null)
      setCode(c)
      setPart(null)
      scene.current?.focusCode(c)
    },
    [analysis],
  )

  const selectPart = useCallback(
    (p: PartId | null) => {
      if (plan) return
      setPart(p)
      if (p) scene.current?.focusPart(p)
    },
    [plan],
  )

  function startPlan(next: Plan) {
    setCode(next.code)
    setPart(next.part)
    setPlan(next)
    setStepIndex(0)
    setPlaying(true)
  }

  function closePlan() {
    const p = plan
    setPlan(null)
    if (p?.code) {
      scene.current?.focusCode(p.code)
    } else if (p?.part) {
      scene.current?.focusPart(p.part)
    }
  }

  function goto(i: number) {
    if (!plan) return
    setStepIndex(Math.max(0, Math.min(plan.steps.length - 1, i)))
  }

  // While playing, move on once a step's animation has run through once.
  const onStepLoop = useCallback(() => {
    if (!playing || !plan) return
    setStepIndex((i) => {
      if (i >= plan.steps.length - 1) {
        setPlaying(false)
        return i
      }
      return i + 1
    })
  }, [playing, plan])

  const scenePlan = useMemo(() => (plan ? { steps: plan.steps, index: stepIndex } : null), [plan, stepIndex])
  const step = plan?.steps[stepIndex] ?? null
  const link = analysis.commonLink

  return (
    <div className="h-full flex">
      {/* ── 3D view ── */}
      <div className="relative flex-1 min-w-0 bg-surface">
        <FaultMapView
          analysis={analysis}
          selection={{ code, part }}
          showBody={showBody}
          allWiring={allWiring}
          plan={scenePlan}
          bottomInset={plan ? 190 : 0}
          onReady={(s) => (scene.current = s)}
          onCodeClick={selectCode}
          onPartClick={selectPart}
          onStepLoop={onStepLoop}
        />

        <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-none">
          <div className="bg-black/60 backdrop-blur rounded-lg px-3 py-2 text-[11px] text-gray-300 space-y-1 border border-white/5">
            <Legend dot="bg-red-500" text="Fault shows here" />
            <Legend dot="bg-amber-400" text="Likely shared cause" />
            <Legend line="bg-amber-300" text="Power feed" />
            <Legend line="bg-cyan-300" text="Sensor signal" />
            <div className="text-gray-500 pt-0.5">Flickering sparks: intermittent fault</div>
          </div>
        </div>

        <div className="absolute top-3 right-3 flex gap-1.5">
          <ViewButton title="Whole car" onClick={() => scene.current?.focusOverview()}>
            <Crosshair size={15} />
          </ViewButton>
          <ViewButton title={showBody ? 'Hide body' : 'Show body'} active={!showBody} onClick={() => setShowBody((b) => !b)}>
            {showBody ? <Eye size={15} /> : <EyeOff size={15} />}
          </ViewButton>
          <ViewButton title="Show all wiring" active={allWiring} onClick={() => setAllWiring((w) => !w)}>
            <Cable size={15} />
          </ViewButton>
        </div>

        {!plan && (
          <div className="absolute bottom-3 left-3 text-[11px] text-gray-500 pointer-events-none">
            Drag to turn · scroll to zoom · right-drag to pan · click a part or a code
          </div>
        )}

        {plan && step && (
          <div className="absolute bottom-3 left-3 right-3 flex justify-center pointer-events-none">
            <div className="pointer-events-auto w-full max-w-2xl bg-surface-raised/95 backdrop-blur border border-surface-overlay rounded-xl shadow-2xl">
              <div className="flex items-center gap-2 px-4 pt-3">
                <Wrench size={14} className="text-accent shrink-0" />
                <span className="text-xs text-muted truncate">{plan.title}</span>
                <span className="ml-auto text-xs text-muted whitespace-nowrap">
                  Step {stepIndex + 1} of {plan.steps.length}
                </span>
                <button onClick={closePlan} className="text-muted hover:text-white" title="Close">
                  <X size={15} />
                </button>
              </div>
              <div className="px-4 pt-1.5 pb-2">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-accent/20 text-accent text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                    {ACTION_LABEL[step.action]}
                  </span>
                  <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                </div>
                <p className="text-xs text-gray-300 mt-1">{step.detail}</p>
                {step.expect && (
                  <p className="text-xs text-emerald-300 mt-1">
                    <span className="text-emerald-500 font-medium">Healthy: </span>
                    {step.expect}
                  </p>
                )}
                {step.ifBad && (
                  <p className="text-xs text-amber-300 mt-0.5">
                    <span className="text-amber-500 font-medium">If not: </span>
                    {step.ifBad}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 px-3 pb-3">
                <button
                  onClick={() => goto(stepIndex - 1)}
                  disabled={stepIndex === 0}
                  className="p-1.5 rounded-md hover:bg-surface-elevated disabled:opacity-30 text-gray-300"
                  title="Previous step"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium"
                >
                  {playing ? <Pause size={13} /> : <Play size={13} />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  onClick={() => goto(stepIndex + 1)}
                  disabled={stepIndex === plan.steps.length - 1}
                  className="p-1.5 rounded-md hover:bg-surface-elevated disabled:opacity-30 text-gray-300"
                  title="Next step"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  onClick={() => scene.current?.replayStep()}
                  className="p-1.5 rounded-md hover:bg-surface-elevated text-gray-300"
                  title="Replay this step"
                >
                  <RotateCcw size={14} />
                </button>
                <div className="flex-1 flex gap-1 ml-2">
                  {plan.steps.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => goto(i)}
                      title={s.title}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        i === stepIndex ? 'bg-accent' : i < stepIndex ? 'bg-accent/40' : 'bg-surface-overlay'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Side panel ── */}
      <aside className="w-[360px] shrink-0 border-l border-surface-overlay bg-surface-raised overflow-y-auto">
        <div className="p-4 flex flex-col gap-4">
          <div>
            <h1 className="text-lg font-bold text-white">Fault Map</h1>
            <p className="text-xs text-muted mt-0.5">
              {source === 'scan' && lastScanTime && `From your scan at ${new Date(lastScanTime).toLocaleTimeString()}`}
              {source === 'scan' && !lastScanTime && 'From your latest scan'}
              {source === 'example' && SAMPLE_LABEL}
              {source === 'healthy' && 'Your latest scan'}
            </p>
          </div>

          {source === 'example' && (
            <Notice>
              {dtcs.length > 0 ? (
                <>
                  Showing the example codes.{' '}
                  <button className="text-accent hover:underline" onClick={() => setPreferExample(false)}>
                    Show my scan
                  </button>
                </>
              ) : (
                'No codes have been read in this session, so this shows the example scan. Connect and scan on the Diagnostics page to map your own.'
              )}
            </Notice>
          )}

          {source === 'healthy' && (
            <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm">
              <div className="flex items-center gap-2 text-green-300 font-medium">
                <CheckCircle2 size={16} /> No fault codes
              </div>
              <p className="text-xs text-gray-300 mt-1">Your latest scan found nothing stored, pending or permanent.</p>
              <button className="text-xs text-accent hover:underline mt-2" onClick={() => setPreferExample(true)}>
                Show the example codes instead
              </button>
            </div>
          )}

          {source === 'scan' && (
            <button className="self-start text-[11px] text-muted hover:text-accent" onClick={() => setPreferExample(true)}>
              Show the example codes instead
            </button>
          )}

          {link && (
            <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wide">
                <AlertTriangle size={13} /> Check this first
              </div>
              <h2 className="text-sm font-semibold text-white mt-1">{PARTS[link.part].name}</h2>
              <p className="text-xs text-gray-300 mt-1">
                It feeds {link.locations.length} of the {analysis.locations.length} places with faults (
                {link.locations.map((l) => PARTS[l].short.toLowerCase()).join(', ')}). One fault in this feed could set{' '}
                <span className="font-mono text-amber-200">{link.codes.join(', ')}</span> together.
              </p>
              <p className="text-[11px] text-gray-500 mt-1">The likeliest place to start, not a confirmed fault.</p>
              <div className="flex gap-2 mt-2.5">
                <button
                  onClick={() => {
                    setPlan(null)
                    setCode(null)
                    setPart(link.part)
                    scene.current?.focusPart(link.part)
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-500/40 text-amber-200 hover:bg-amber-500/10 text-xs"
                >
                  <MapPin size={12} /> Show on car
                </button>
                {analysis.commonLinkPlan.length > 0 && (
                  <button
                    onClick={() =>
                      startPlan({ title: `Check the ${PARTS[link.part].short} feed`, steps: analysis.commonLinkPlan, code: null, part: link.part })
                    }
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-black text-xs font-medium"
                  >
                    <Play size={12} /> Walk through the check
                  </button>
                )}
              </div>
            </section>
          )}

          {analysis.locations.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Where the faults show</h2>
              <div className="flex flex-col gap-1.5">
                {analysis.locations.map((loc) => (
                  <div
                    key={loc.part}
                    className={`rounded-lg border px-3 py-2 ${
                      selected?.location === loc.part ? 'border-accent/60 bg-accent/10' : 'border-surface-overlay bg-surface'
                    }`}
                  >
                    <button
                      className="flex items-center gap-2 w-full text-left"
                      onClick={() => {
                        setPlan(null)
                        setCode(null)
                        setPart(loc.part)
                        scene.current?.focusPart(loc.part)
                      }}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${loc.active ? 'bg-red-500' : 'bg-amber-400'}`} />
                      <span className="text-sm text-white">{PARTS[loc.part].short}</span>
                    </button>
                    <div className="flex flex-wrap gap-1 mt-1.5 pl-4">
                      {loc.faults.map((f) => (
                        <CodeChip key={f.code} fault={f} selected={f.code === code} onClick={() => selectCode(f.code)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {selected && <CodeDetail fault={selected} onPart={selectPart} onPlay={startPlan} playing={plan?.code === selected.code} />}

          {part && !selected && <PartDetail part={part} analysis={analysis} onCode={selectCode} />}

          <p className="text-[11px] text-gray-500 flex gap-1.5">
            <Info size={12} className="shrink-0 mt-0.5" />
            Parts are placed roughly, to show where to look. Confirm locations, pin numbers and specs in the repair manual
            for your car before you buy parts.
          </p>
        </div>
      </aside>
    </div>
  )
}

function CodeDetail({
  fault,
  onPart,
  onPlay,
  playing,
}: {
  fault: Fault
  onPart(p: PartId): void
  onPlay(p: Plan): void
  playing: boolean
}) {
  const info = fault.info
  const ranked = info ? [...info.suspects].sort((a, b) => b.weight - a.weight) : []
  return (
    <section className="rounded-lg border border-surface-overlay bg-surface p-3 flex flex-col gap-3">
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono font-bold text-white">{fault.code}</span>
          {fault.statuses.map((s) => (
            <span key={s} className={`px-1.5 py-px rounded border text-[10px] capitalize ${STATUS_STYLE[s]}`}>
              {s}
            </span>
          ))}
        </div>
        <h2 className="text-sm text-white mt-1">{fault.title}</h2>
        {info && <p className="text-xs text-gray-400 mt-1">{info.summary}</p>}
        {!fault.active && (
          <p className="text-[11px] text-amber-300/80 mt-1">
            Permanent only: the car confirmed this fault before but has not seen it recently. It clears itself once the car
            re-tests and passes.
          </p>
        )}
      </div>

      {info ? (
        <>
          <div>
            <h3 className="text-[11px] font-semibold text-muted uppercase tracking-wide mb-1.5">Likely causes</h3>
            <div className="flex flex-col gap-1">
              {ranked.map((s, i) => (
                <button
                  key={s.part}
                  onClick={() => onPart(s.part)}
                  className="text-left rounded-md px-2 py-1.5 hover:bg-surface-elevated group"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                        i === 0 ? 'bg-amber-400 text-black' : 'bg-surface-overlay text-amber-200'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="text-gray-200 group-hover:text-white">{PARTS[s.part].short}</span>
                    <span className="ml-auto text-muted tabular-nums">{Math.round(s.weight * 100)}%</span>
                  </div>
                  <div className="ml-6 mt-1 h-1 rounded-full bg-surface-overlay overflow-hidden">
                    <div className="h-full bg-amber-400/70" style={{ width: `${s.weight * 100}%` }} />
                  </div>
                  <div className="ml-6 mt-0.5 text-[11px] text-gray-500">{s.why}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center mb-1.5">
              <h3 className="text-[11px] font-semibold text-muted uppercase tracking-wide">How to fix it</h3>
              <button
                onClick={() => onPlay({ title: `${fault.code}: ${fault.title}`, steps: info.steps, code: fault.code, part: null })}
                className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium"
              >
                <Play size={11} /> {playing ? 'Restart' : 'Simulate the fix'}
              </button>
            </div>
            <ol className="flex flex-col gap-1">
              {info.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span className="text-muted tabular-nums w-4 text-right shrink-0">{i + 1}.</span>
                  <span className="text-gray-300">{s.title}</span>
                </li>
              ))}
            </ol>
          </div>
        </>
      ) : (
        <p className="text-xs text-gray-400">
          This code is not in CarDiag's repair library yet, so there are no steps to show. It is shown on the {PARTS[fault.location].short.toLowerCase()} by
          its system letter. Look the code up in the repair manual for your car.
        </p>
      )}
    </section>
  )
}

function PartDetail({
  part,
  analysis,
  onCode,
}: {
  part: PartId
  analysis: ReturnType<typeof analyze>
  onCode(c: string): void
}) {
  const p = PARTS[part]
  const suspect = analysis.suspects.find((s) => s.part === part)
  const shows = analysis.locations.find((l) => l.part === part)
  return (
    <section className="rounded-lg border border-surface-overlay bg-surface p-3">
      <h2 className="text-sm font-semibold text-white">{p.name}</h2>
      <p className="text-xs text-gray-400 mt-1">{p.role}</p>
      <p className="text-xs text-gray-500 mt-1">
        <span className="text-gray-400">Where: </span>
        {p.where}
      </p>
      {shows && (
        <div className="mt-2">
          <div className="text-[11px] text-muted mb-1">Codes that show here</div>
          <div className="flex flex-wrap gap-1">
            {shows.faults.map((f) => (
              <CodeChip key={f.code} fault={f} selected={false} onClick={() => onCode(f.code)} />
            ))}
          </div>
        </div>
      )}
      {suspect && (
        <div className="mt-2">
          <div className="text-[11px] text-muted mb-1">Could cause</div>
          <div className="flex flex-wrap gap-1">
            {suspect.codes.map((c) => {
              const f = analysis.faults.find((x) => x.code === c)!
              return <CodeChip key={c} fault={f} selected={false} onClick={() => onCode(c)} />
            })}
          </div>
        </div>
      )}
      {!shows && !suspect && <p className="text-xs text-gray-500 mt-2">None of the current codes point here.</p>}
    </section>
  )
}

function CodeChip({ fault, selected, onClick }: { fault: Fault; selected: boolean; onClick(): void }) {
  return (
    <button
      onClick={onClick}
      title={fault.title}
      className={`px-1.5 py-0.5 rounded border font-mono text-[11px] font-semibold transition-colors ${
        fault.active ? 'bg-red-500/15 text-red-300 border-red-500/40' : 'bg-amber-500/10 text-amber-200 border-amber-500/30'
      } ${selected ? 'ring-1 ring-white' : 'hover:brightness-125'}`}
    >
      {fault.code}
    </button>
  )
}

function Legend({ dot, line, text }: { dot?: string; line?: string; text: string }) {
  return (
    <div className="flex items-center gap-2">
      {dot && <span className={`w-2 h-2 rounded-full ${dot}`} />}
      {line && <span className={`w-3 h-0.5 rounded ${line}`} />}
      <span>{text}</span>
    </div>
  )
}

function ViewButton({
  title,
  active,
  onClick,
  children,
}: {
  title: string
  active?: boolean
  onClick(): void
  children: React.ReactNode
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`p-2 rounded-lg border backdrop-blur transition-colors ${
        active ? 'bg-accent/30 border-accent/60 text-white' : 'bg-black/50 border-white/10 text-gray-300 hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200 flex gap-2">
      <Info size={13} className="shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  )
}
