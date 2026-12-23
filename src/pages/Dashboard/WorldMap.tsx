import { useMemo, useState } from 'react'
import Avatar from '../../components/atoms/Avatar'
import StatusBadge from '../../components/atoms/StatusBadge'
import type { Attention } from '../../lib/proAttention'
import { LAND, PLACES } from '../../lib/world'

export type MapShop = { id: string; name: string; countries: string[]; attention: Attention[] }
type Health = 'red' | 'amber' | 'green'
const WORDS: Record<Health, string> = { red: 'needs attention', amber: 'worth a look', green: 'fine' }
const UNKNOWN = 'Country not known'
const SIGN: Record<Health, string> = { red: '!', amber: '•', green: '' }
const healthOf = (shops: MapShop[]): Health => shops.some(s => s.attention.some(a => a.level === 'red')) ? 'red' : shops.some(s => s.attention.length) ? 'amber' : 'green'

// Width to height of the picture; the whole world, or just the part with customers when they sit close together.
const SHAPE = 2.2
const WORLD = { x: 0, y: 2, w: 360 }
export function frame(places: [number, number][]) {
  if (!places.length) return WORLD
  const xs = places.map(p => p[0] + 180), ys = places.map(p => 90 - p[1])
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys)
  const w = Math.min(360, Math.max(70, (right - left) * 1.3, (bottom - top) * 1.4 * SHAPE)), h = w / SHAPE
  const hold = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max))
  return { x: hold((left + right - w) / 2, 360 - w), y: hold((top + bottom - h) / 2, 166 - h), w }
}

// Where debbit's customers are, coloured by the worst thing on any customer's page in that country. The country is the one set on the
// business itself; a customer with businesses in two countries counts in both. The list under the map says the same without the picture.
export default function WorldMap({ shops, onOpen }: { shops: MapShop[]; onOpen: (id: string) => void }) {
  const [whole, setWhole] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const groups = useMemo(() => {
    const by = new Map<string, MapShop[]>()
    for (const s of shops) for (const c of s.countries.length ? s.countries : [UNKNOWN]) by.set(c, [...(by.get(c) ?? []), s])
    return [...by].map(([country, list]) => ({ country, list, health: healthOf(list), at: PLACES[country] as [number, number] | undefined })).sort((a, b) => Number(a.country === UNKNOWN) - Number(b.country === UNKNOWN) || b.list.length - a.list.length || a.country.localeCompare(b.country))
  }, [shops])
  // Neighbours can touch on a small screen: the one that needs you most lies on top.
  const order = 'green amber red'
  const placed = groups.filter(g => g.at).sort((a, b) => order.indexOf(a.health) - order.indexOf(b.health) || a.list.length - b.list.length), near = useMemo(() => frame(placed.map(g => g.at!)), [groups])
  const v = whole ? WORLD : near, h = v.w / SHAPE, one = groups.find(g => g.country === chosen)
  const say = (g: (typeof groups)[number]) => `${g.country}: ${g.list.length} customer${g.list.length === 1 ? '' : 's'}, ${WORDS[g.health]}`
  return (
    <section className="card" style={{ marginBottom: 14 }}>
      <div className="card-top">
        <div><h2>Where customers are</h2><p className="card-sub">Coloured by the customer who needs you most in each country</p></div>
        {near.w < 360 && <div className="seg" role="group" aria-label="How much to show">
          <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>Close up</button>
          <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>World</button>
        </div>}
      </div>
      <div className="world">
        <svg viewBox={`${v.x} ${v.y} ${v.w} ${h}`} aria-hidden="true"><path d={LAND} /></svg>
        {placed.map(g => {
          const left = (g.at![0] + 180 - v.x) / v.w * 100, top = (90 - g.at![1] - v.y) / h * 100, size = Math.min(56, 26 + 5 * Math.sqrt(g.list.length))
          return <button type="button" key={g.country} className={`world-dot world-${g.health}`} style={{ left: `${left}%`, top: `${top}%`, minWidth: size, height: size }} aria-label={say(g)} title={say(g)} aria-pressed={chosen === g.country} onClick={() => setChosen(chosen === g.country ? null : g.country)}>{SIGN[g.health]}{g.list.length}</button>
        })}
      </div>
      <div className="world-list">
        {groups.map(g => <button type="button" key={g.country} className="btn btn-ghost btn-sm" aria-pressed={chosen === g.country} onClick={() => setChosen(chosen === g.country ? null : g.country)}><i className={`world-${g.health}`} aria-hidden="true" />{g.country} ({g.list.length})<span className="world-say">, {WORDS[g.health]}</span></button>)}
      </div>
      {one && <div className="rows" aria-label={one.country} role="group">
        {[...one.list].sort((a, b) => 'red amber green'.indexOf(healthOf([a])) - 'red amber green'.indexOf(healthOf([b]))).map(s => (
          <button type="button" key={s.id} onClick={() => onOpen(s.id)}>
            <Avatar name={s.name} />
            <span className="grow"><b className="truncate">{s.name}</b><span>{s.attention[0]?.text ?? 'Nothing needs you'}</span></span>
            <StatusBadge variant={healthOf([s])}>{s.attention[0]?.area ?? 'Fine'}</StatusBadge>
          </button>
        ))}
      </div>}
    </section>
  )
}
