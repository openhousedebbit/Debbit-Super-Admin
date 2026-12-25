import { CSSProperties, PointerEvent, useId, useState } from 'react'

// Small charts for Super Admin, drawn in plain SVG so the home page doesn't load the charts library. They only draw the figures given.

export interface Point { label: string; value: number }

/** Filled line over time. Hover, touch or the arrow keys read one day at a time. */
export function AreaChart({ points, label, unit, color = 'var(--chart-1)', height = 200 }: { points: Point[]; label: string; unit: string; color?: string; height?: number }) {
  const id = useId()
  const [at, setAt] = useState<number | null>(null)
  if (points.length < 2) return null
  const W = 1000, H = 300, top = Math.max(...points.map(p => p.value), 1) * 1.12
  const x = (i: number) => (i / (points.length - 1)) * W
  const y = (v: number) => H - (v / top) * H
  const line = points.map((p, i) => {
    if (!i) return `M0 ${y(p.value)}`
    const mid = (x(i - 1) + x(i)) / 2
    return `C${mid} ${y(points[i - 1].value)} ${mid} ${y(p.value)} ${x(i)} ${y(p.value)}`
  }).join('')
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))))
  }
  const shown = at === null ? points.length - 1 : Math.min(at, points.length - 1)
  const left = (shown / (points.length - 1)) * 100
  const ticks = [0, Math.floor((points.length - 1) / 3), Math.floor(((points.length - 1) * 2) / 3), points.length - 1]
  return (
    <div className="area-chart">
      <div className="area-plot" style={{ height }} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={shown}
        aria-valuetext={`${points[shown].label}: ${points[shown].value.toLocaleString()} ${unit}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={e => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault(); setAt(Math.max(0, Math.min(points.length - 1, shown + (e.key === 'ArrowRight' ? 1 : -1))))
        }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".26" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
          {[0.25, 0.5, 0.75, 1].map(g => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
          <path d={`${line}L${W} ${H}L0 ${H}Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        </svg>
        {at !== null && <span className="area-cross" style={{ left: `${left}%` }} />}
        <span className="area-dot" style={{ left: `${left}%`, top: `${(y(points[shown].value) / H) * 100}%`, background: color }} />
        {at !== null && <div className="chart-tip" style={{ left: `clamp(64px, ${left}%, calc(100% - 64px))` }}><b>{points[shown].value.toLocaleString()}</b> {unit}<span>{points[shown].label}</span></div>}
      </div>
      <div className="area-axis" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{points[t].label}</span>)}</div>
    </div>
  )
}

export interface Part { name: string; value: number; color: string }

/** Ring with its legend beside it. Every part is named with its number, so nothing depends on colour alone. */
export function Donut({ parts, centre, centreLabel, label }: { parts: Part[]; centre: string | number; centreLabel: string; label: string }) {
  const [on, setOn] = useState<string | null>(null)
  const total = parts.reduce((n, p) => n + p.value, 0)
  const live = parts.filter(p => p.value > 0), R = 42, C = 2 * Math.PI * R, gap = live.length > 1 ? 2.5 : 0
  let start = 0
  return (
    <div className="donut">
      <div className="donut-ring">
        <svg viewBox="0 0 100 100" role="img" aria-label={`${label}: ${parts.map(p => `${p.name} ${p.value}`).join(', ')}`}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--bg-elevated)" strokeWidth="11" />
          {live.map(p => {
            const len = (p.value / total) * C, from = start
            start += len
            return <circle key={p.name} cx="50" cy="50" r={R} fill="none" stroke={p.color} strokeWidth={on === p.name ? 14 : 11} strokeDasharray={`${Math.max(len - gap, 1)} ${C}`} strokeDashoffset={-from - gap / 2}
              transform="rotate(-90 50 50)" opacity={on && on !== p.name ? 0.35 : 1} onPointerEnter={() => setOn(p.name)} onPointerLeave={() => setOn(null)} />
          })}
        </svg>
        <div className="donut-centre"><b>{centre}</b><span>{centreLabel}</span></div>
      </div>
      <ul className="donut-legend">
        {parts.map(p => <li key={p.name} onPointerEnter={() => setOn(p.name)} onPointerLeave={() => setOn(null)}><i style={{ background: p.color }} /><span>{p.name}</span><b>{p.value}</b></li>)}
      </ul>
    </div>
  )
}

export interface BarRow { id: string; name: string; value: number; onOpen?: () => void }

/** Ranked bars, longest first. */
export function Bars({ rows, color = 'var(--chart-1)', format = (n: number) => n.toLocaleString() }: { rows: BarRow[]; color?: string; format?: (n: number) => string }) {
  const top = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className="bars">
      {rows.map(r => {
        const body = <><span className="bars-name">{r.name}</span><b>{format(r.value)}</b><span className="bars-track"><i style={{ width: `${(r.value / top) * 100}%`, background: color }} /></span></>
        return r.onOpen ? <button key={r.id} type="button" className="bars-row" onClick={r.onOpen}>{body}</button> : <div key={r.id} className="bars-row">{body}</div>
      })}
    </div>
  )
}

/** How full something is. Amber from 85%, red from 90%, the same limits as "needs attention". */
export function Meter({ percent, label }: { percent: number; label: string }) {
  const tone = percent >= 90 ? 'var(--ring-bad)' : percent >= 85 ? 'var(--ring-warn)' : 'var(--chart-2)'
  return <span className="meter" role="img" aria-label={`${label} ${percent}%`}><i style={{ '--w': `${Math.min(percent, 100)}%`, background: tone } as CSSProperties} /></span>
}
