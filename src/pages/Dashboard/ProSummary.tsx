import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, CircleCheck, CreditCard, Sparkles, Store, Wallet } from 'lucide-react'
import StatCard from '../../components/molecules/StatCard'
import Notice from '../../components/molecules/Notice'
import StatusBadge from '../../components/atoms/StatusBadge'
import Avatar from '../../components/atoms/Avatar'
import Mark from '../../components/atoms/Mark'
import { AreaChart, Bars, Meter } from '../../components/charts/charts'
import PaidDonut from '../../components/charts/PaidDonut'
import { ProCustomer, ProShopRow, ProSubscription } from '../../types'
import { PROBLEM_TEXT, ago, callPro, callProBilling, callProCrm, paidState } from '../../lib/pro'
import { attentionFor } from '../../lib/proAttention'

// The land outlines are 50 KB, so the map comes after the page's own figures.
const WorldMap = lazy(() => import('./WorldMap'))

type Summary = { month: string; received: Record<string, number>; payments: number }
type Measure = 'documents' | 'sign_ins'
const dayText = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// debbit Pro at a glance on the Dashboard: activity across customers, who has paid, money received this month, AI questions, who needs
// attention and how full each server is. Same read-only feed and Supabase records as the Pro customers page.
export default function ProSummary() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<ProShopRow[] | null>(null)
  const [subs, setSubs] = useState<Map<string, ProSubscription> | null>(null)
  const [cards, setCards] = useState<Map<string, ProCustomer>>(new Map())
  const [money, setMoney] = useState<Summary | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [measure, setMeasure] = useState<Measure>('documents')

  const load = useCallback(async () => {
    const [shops, bill, crm, sum] = await Promise.all([callPro<{ shops: ProShopRow[] }>('shops'), callProBilling<{ subscriptions: ProSubscription[] }>({ op: 'list' }),
      callProCrm<{ customers: ProCustomer[] }>({ op: 'list' }), callProBilling<Summary>({ op: 'summary' })])
    if (shops.ok) { setRows(shops.data.shops); setNote(null) } else { setRows(null); setNote(shops.error) }
    setSubs(bill.ok ? new Map(bill.data.subscriptions.map(x => [x.shop_id, x])) : null)
    setCards(crm.ok ? new Map(crm.data.customers.map(x => [x.shop_id, x])) : new Map())
    setMoney(sum.ok ? sum.data : null)
  }, [])
  useEffect(() => { void load() }, [load])

  // Each site's own daily counts added up by date. Sites without the richer feed send none, so the card says how many are counted.
  const daily = useMemo(() => {
    const by = new Map<string, { documents: number; sign_ins: number }>()
    for (const r of rows ?? []) for (const d of r.figures?.daily ?? []) {
      const t = by.get(d.date) ?? { documents: 0, sign_ins: 0 }
      by.set(d.date, { documents: t.documents + d.documents, sign_ins: t.sign_ins + d.sign_ins })
    }
    return [...by].sort(([a], [b]) => a.localeCompare(b))
  }, [rows])

  if (note) return <Notice>debbit Pro: {note}</Notice>
  const loading = rows === null
  const list = rows ?? []
  const nameOf = (r: ProShopRow) => cards.get(r.id)?.business_name ?? r.figures?.businesses[0]?.name ?? r.id
  const active = list.filter(r => (r.figures?.people.signed_in_last_7_days ?? 0) > 0).length
  const paid = subs ? list.map(r => paidState(subs.get(r.id))) : null
  const notPaid = paid ? paid.filter(p => p.rank === 0).length : null
  const ai = list.reduce((n, r) => n + (r.figures?.ai_this_month.questions ?? 0), 0)
  const aiOn = list.filter(r => r.gateway?.ai).length
  const looked = list.map(r => ({ r, a: attentionFor(r, subs ? subs.get(r.id) ?? null : undefined, cards.get(r.id) ?? null) }))
  const attention = looked.filter(x => x.a.some(a => a.level === 'red'))
  const received = money ? Object.entries(money.received).map(([c, v]) => `${c} ${v.toLocaleString()}`).join(' + ') || '0' : '—'
  const counted = list.filter(r => r.figures?.daily?.length).length
  const unit = measure === 'documents' ? 'documents' : 'sign-ins'
  const total = daily.reduce((n, [, d]) => n + d[measure], 0)
  const busiest = list.filter(r => r.figures).map(r => ({ id: r.id, name: nameOf(r), value: Object.values(r.figures!.activity.last_30_days).reduce<number>((n, v) => n + (v ?? 0), 0), onOpen: () => navigate(`/pro/${r.id}`) }))
    .sort((a, b) => b.value - a.value).slice(0, 6)
  // Sites that can't be read come first, then the fullest disks.
  const servers = [...list].sort((a, b) => (b.figures?.health.disk_used_percent ?? 101) - (a.figures?.health.disk_used_percent ?? 101)).slice(0, 6)
  const wait = <span className="skeleton" style={{ width: '100%', height: 168 }} />

  return (
    <>
      <div className="home-lead">
        <section className="card">
          <div className="card-top">
            <div>
              <h2>{measure === 'documents' ? 'Documents made' : 'Sign-ins'}, last 30 days</h2>
              <p className="hero-value">{loading ? <span className="skeleton" style={{ width: 130, height: 38 }} /> : daily.length ? total.toLocaleString() : '—'}</p>
              {!loading && list.length > 0 && <p className="card-sub">{counted === list.length ? `from all ${list.length} customers` : `from ${counted} of ${list.length} customers; the rest send no daily counts`}</p>}
            </div>
            <div className="seg" role="group" aria-label="What to show">
              <button type="button" aria-pressed={measure === 'documents'} onClick={() => setMeasure('documents')}>Documents</button>
              <button type="button" aria-pressed={measure === 'sign_ins'} onClick={() => setMeasure('sign_ins')}>Sign-ins</button>
            </div>
          </div>
          {loading ? wait : daily.length > 1
            ? <AreaChart label={`${unit} by day`} unit={unit} height={220} color={measure === 'documents' ? 'var(--chart-1)' : 'var(--chart-2)'} points={daily.map(([d, v]) => ({ label: dayText(d), value: v[measure] }))} />
            : <p className="card-sub">Daily counts show here once the sites send them (richer admin feed).</p>}
        </section>
        <section className="card">
          <div className="card-top"><h2>Paid or not</h2><button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/billing')}>Billing</button></div>
          {loading ? wait : paid ? <PaidDonut states={paid} /> : <p className="card-sub">Payments are not set up yet.</p>}
        </section>
      </div>

      <div className="kpi-grid" style={{ marginBottom: 14 }}>
        <StatCard title="Customers" icon={<Store size={17} />} value={loading ? '…' : list.length} subtext={`${active} used it this week`} />
        <StatCard title="Received this month" icon={<Wallet size={17} />} value={loading ? '…' : received} subtext={money ? `${money.payments} payment${money.payments === 1 ? '' : 's'} recorded` : 'payments not set up'} accentColor="green" />
        <StatCard title="Not paid" icon={<CreditCard size={17} />} value={loading ? '…' : notPaid ?? '—'} subtext="overdue or trial ended" accentColor={notPaid ? 'red' : 'green'} />
        <StatCard title="AI questions" icon={<Sparkles size={17} />} value={loading ? '…' : ai} subtext={`this month, AI on for ${aiOn}`} />
        <StatCard title="Need attention" icon={<BellRing size={17} />} value={loading ? '…' : attention.length} subtext="something red on their page" accentColor={attention.length ? 'red' : 'green'} />
      </div>

      {list.length > 0 && <Suspense fallback={null}>
        <WorldMap onOpen={id => navigate(`/pro/${id}`)} shops={looked.map(({ r, a }) => ({ id: r.id, name: nameOf(r), attention: a, countries: [...new Set((r.figures?.businesses ?? []).flatMap(b => b.country ? [b.country] : []))] }))} />
      </Suspense>}

      <div className="home-trio">
        <section className="card">
          <div className="card-top"><h2>Needs attention</h2><button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/pro')}>All customers</button></div>
          {loading ? wait : attention.length === 0 ? <div style={{ textAlign: 'center', padding: '28px 0', fontSize: 13 }}><div className="empty-icon"><CircleCheck size={20} aria-hidden /></div>Nothing is red today.</div> : (
            <div className="rows">
              {attention.slice(0, 6).map(({ r, a }) => (
                <button type="button" key={r.id} onClick={() => navigate(`/pro/${r.id}`)}>
                  <Avatar name={nameOf(r)} />
                  <span className="grow"><b className="truncate">{nameOf(r)}</b><span>{a[0].text}{a.length > 1 ? `, and ${a.length - 1} more` : ''}</span></span>
                  <StatusBadge variant={a[0].level}>{a[0].area}</StatusBadge>
                </button>
              ))}
              {attention.length > 6 && <p className="card-sub">and {attention.length - 6} more on Customers</p>}
            </div>
          )}
        </section>
        <section className="card">
          <div className="card-top"><div><h2>Busiest customers</h2><p className="card-sub">Documents in the last 30 days</p></div></div>
          {loading ? wait : busiest.length ? <Bars rows={busiest} /> : <p className="card-sub">No activity to show yet.</p>}
        </section>
        <section className="card">
          <div className="card-top"><div><h2>Servers</h2><p className="card-sub">Fullest disk first</p></div><button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/sync')}>Site health</button></div>
          {loading ? wait : (
            <div className="rows">
              {servers.map(r => {
                const h = r.figures?.health, disk = h?.disk_used_percent
                return (
                  <button type="button" key={r.id} onClick={() => navigate(`/pro/${r.id}?tab=health`)}>
                    <span className="grow"><b className="truncate">{nameOf(r)}</b><span>{h ? (h.last_backup_at ? `Backup ${ago(h.last_backup_at)}` : 'No backup found') : PROBLEM_TEXT[r.problem ?? 'unreachable']}</span></span>
                    {disk == null ? <Mark state={h ? 'none' : 'bad'} /> : <><Meter percent={disk} label="Disk used" /><span style={{ width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{disk}%</span></>}
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
