import { ReactNode } from 'react'
import Mark from '../../components/atoms/Mark'
import { ProUse } from '../../types'
import { fmt } from '../../lib/pro'
import { DISTRIBUTION_ROWS, TRANSPORT_ROWS } from '../../lib/proUse'
import { kindLabel } from '../../../supabase/functions/_shared/businessKinds'

const muted = { color: 'var(--text-muted)' }
const right = { textAlign: 'right' as const }

function Counts<K extends string>({ title, about, rows, week, month, setUp }: { title: string; about: string; rows: { key: K; label: string }[]; week: Record<K, number | null>; month: Record<K, number | null>; setUp: [string, number | null][] }) {
  return (
    <div className="card" style={{ fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 12, ...muted, marginBottom: 10 }}>{about}</div>
      <table style={{ width: '100%' }}>
        <thead><tr style={muted}><th scope="col">What was done</th><th scope="col" style={right}>7 days</th><th scope="col" style={right}>30 days</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.key}><td>{r.label}</td><td style={right}>{fmt(week[r.key])}</td><td style={right}>{fmt(month[r.key])}</td></tr>)}</tbody>
      </table>
      <div style={{ fontWeight: 600, margin: '16px 0 6px' }}>Set up now</div>
      {setUp.map(([label, n]) => <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '5px 0' }}><span style={muted}>{label}</span><span>{fmt(n)}</span></div>)}
    </div>
  )
}

// How this shop uses debbit for transport and for distribution: what it switched on, and how many of each it did. Counts only.
export default function UseTab({ use, note }: { use: ProUse | null | undefined; note: string }): ReactNode {
  if (!use) return <div className="card" style={{ fontSize: 13, ...muted }}>{note}</div>
  const t = use.transport, d = use.distribution
  return (
    <>
      <div className="card" style={{ marginBottom: 20, fontSize: 13 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Switched on</div>
        {use.businesses.map(b => (
          <div key={b.name} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 24px', padding: '6px 0' }}>
            <span style={{ flex: '1 1 240px' }}>{b.name}<span style={muted}> · {b.type ? kindLabel(b.type) : 'kind of business not chosen'}</span></span>
            {([['Shipments', b.shipments], ['Van sales', b.van_sales], ['Shelves', b.shelves]] as const).map(([label, on]) => (
              on === null ? <span key={label} style={muted}>{label}: not on this site yet</span> : <Mark key={label} state={on ? 'ok' : 'none'}>{label} {on ? 'on' : 'off'}</Mark>
            ))}
          </div>
        ))}
      </div>
      <div className="duo">
        <Counts title="Transport" about="Shipments count on their pickup day, so one booked for tomorrow shows tomorrow." rows={TRANSPORT_ROWS} week={t.last_7_days} month={t.last_30_days}
          setUp={[['Own trucks and vans', t.set_up.own_trucks], ['Hired trucks', t.set_up.hired_trucks], ['Drivers', t.set_up.drivers], ['Routes with an agreed price', t.set_up.priced_routes]]} />
        <Counts title="Distribution" about="Orders and deliveries count for every shop, not only distributors." rows={DISTRIBUTION_ROWS} week={d.last_7_days} month={d.last_30_days}
          setUp={[['Vans that sell', d.set_up.vans], ['Visit plans', d.set_up.visit_plans], ['Supplier schemes', d.set_up.supplier_schemes], ['Free goods offers', d.set_up.free_goods_offers]]} />
      </div>
    </>
  )
}
