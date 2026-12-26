import { Coins, Receipt, Sparkles } from 'lucide-react'
import { Bars } from '../../components/charts/charts'
import DataTable from '../../components/organisms/DataTable/DataTable'
import StatCard from '../../components/molecules/StatCard'
import { ColumnDef } from '../../types'
import { estimateUsd, fmt } from '../../lib/pro'
import { billingStyles as s } from '../Billing/Billing.styles'
import AiWorkCard from '../../components/molecules/AiWorkCard'
import { addWork } from '../../lib/aiWork'
import { isDistributor, isTransport, kinds } from '../../lib/proUse'
import { ProPage, muted, shopName, useProShops } from './shared'

type ShopRow = { id: string; name: string; calls: number; sales7: number | null; sales30: number | null; bills30: number | null; payments30: number | null; journals30: number | null
  ai: number | null; aiUsd: number | null; support: number | null }
type SideRow = { id: string; name: string; kind: string; shipments: number | null; trips: number | null; delivered: number | null; bills: number | null; trucks: number | null
  orders: number | null; deliveries: number | null; vanSales: number | null; visits: number | null }
type AiRow = { key: string; business: string; month: string; task: string; model: string; calls: number; tokens: number; usd: number | null }

// How each Pro shop uses debbit: documents made, AI questions and their estimated cost, support requests. Counts only.
export default function ProUsage() {
  const { shops, detail, loading, error, load } = useProShops(true)
  const ai: AiRow[] = shops.flatMap(r => (detail[r.id]?.ai_usage ?? []).filter(u => u.task !== 'questions').map((u, i) => ({ key: `${r.id}#${i}`, business: shopName(r), month: u.month, task: u.task, model: u.model, calls: u.calls,
    tokens: u.input_tokens + u.output_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens,
    usd: estimateUsd(u.model, u.input_tokens, u.output_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens) })))
  const month = new Date().toISOString().slice(0, 7)
  const rows: ShopRow[] = shops.map(r => {
    const f = r.figures, a7 = f?.activity.last_7_days, a30 = f?.activity.last_30_days
    const usd = ai.filter(x => x.business === shopName(r) && x.month === month).reduce<number | null>((n, x) => x.usd === null ? n : (n ?? 0) + x.usd, null)
    const calls = ai.filter(x => x.business === shopName(r) && x.month === month).reduce((n, x) => n + x.calls, 0)
    return { id: r.id, name: shopName(r), calls, sales7: a7 ? (a7.sales_invoices ?? 0) + (a7.till_sales ?? 0) : null, sales30: a30 ? (a30.sales_invoices ?? 0) + (a30.till_sales ?? 0) : null,
      bills30: a30?.supplier_bills ?? null, payments30: a30?.payments ?? null, journals30: a30?.journals ?? null,
      ai: f?.ai_this_month.questions ?? null, aiUsd: usd, support: f?.support?.open ?? null }
  })
  const usd = (n: number | null) => n === null ? '—' : `$${n.toFixed(2)}`
  const shopCols: ColumnDef<ShopRow>[] = [
    { key: 'name', header: 'Business', width: '200px', render: r => <span style={{ fontWeight: 600 }}>{r.name}<div style={{ fontSize: 12, ...muted, fontWeight: 400 }}>{r.id}</div></span> },
    { key: 'sales7', header: 'Sales (7d)', width: '90px', align: 'right', render: r => fmt(r.sales7) },
    { key: 'sales30', header: 'Sales (30d)', width: '100px', align: 'right', render: r => fmt(r.sales30) },
    { key: 'bills30', header: 'Bills (30d)', width: '90px', align: 'right', render: r => fmt(r.bills30) },
    { key: 'payments30', header: 'Payments (30d)', width: '110px', align: 'right', render: r => fmt(r.payments30) },
    { key: 'journals30', header: 'Journals (30d)', width: '110px', align: 'right', render: r => fmt(r.journals30) },
    { key: 'calls', header: 'AI calls (month)', width: '120px', align: 'right', render: r => fmt(r.calls) },
    { key: 'ai', header: 'AI questions (month)', width: '140px', align: 'right', render: r => fmt(r.ai) },
    { key: 'aiUsd', header: 'AI cost (month, est.)', width: '140px', align: 'right', render: r => usd(r.aiUsd) },
    { key: 'support', header: 'Support open', width: '100px', align: 'right', render: r => fmt(r.support) },
  ]
  const aiCols: ColumnDef<AiRow>[] = [
    { key: 'month', header: 'Month', width: '90px' },
    { key: 'business', header: 'Business', width: '180px' },
    { key: 'task', header: 'AI job', width: '140px' },
    { key: 'model', header: 'Model', width: '160px' },
    { key: 'calls', header: 'Calls', width: '80px', align: 'right', render: r => fmt(r.calls) },
    { key: 'tokens', header: 'Tokens', width: '110px', align: 'right', render: r => fmt(r.tokens) },
    { key: 'usd', header: 'Cost (est.)', width: '100px', align: 'right', render: r => usd(r.usd) },
  ]
  // Only the customers set up for transport or distribution; the rest would be a row of zeros.
  const sides: SideRow[] = shops.filter(r => isTransport(r.figures?.use) || isDistributor(r.figures?.use)).map(r => {
    const { transport: t, distribution: d } = r.figures!.use!, t30 = t.last_30_days, d30 = d.last_30_days
    const trucks = t.set_up.own_trucks === null ? null : t.set_up.own_trucks + (t.set_up.hired_trucks ?? 0)
    return { id: r.id, name: shopName(r), kind: kinds(r).join(' and '), shipments: t30.shipments, trips: t30.trips, delivered: t30.delivered, bills: t30.freight_bills, trucks,
      orders: d30.sales_orders, deliveries: d30.deliveries, vanSales: d30.van_sales, visits: d30.visits }
  })
  const reporting = shops.filter(r => r.figures?.use).length
  const count = (key: keyof SideRow & string, header: string): ColumnDef<SideRow> => ({ key, header, width: '100px', align: 'right', render: r => fmt(r[key] as number | null) })
  const sideCols: ColumnDef<SideRow>[] = [
    { key: 'name', header: 'Business', width: '200px', render: r => <span style={{ fontWeight: 600 }}>{r.name}<div style={{ fontSize: 12, ...muted, fontWeight: 400 }}>{r.kind}</div></span> },
    count('trucks', 'Trucks now'), count('shipments', 'Shipments'), count('trips', 'Trips'), count('delivered', 'Delivered'), count('bills', 'Freight bills'),
    count('orders', 'Sales orders'), count('deliveries', 'Deliveries'), count('vanSales', 'Van sales'), count('visits', 'Visits'),
  ]
  const sum = (k: keyof ShopRow) => rows.reduce((n, r) => n + (typeof r[k] === 'number' ? (r[k] as number) : 0), 0)
  const top = (k: 'sales30' | 'calls') => rows.map(r => ({ id: r.id, name: r.name, value: r[k] ?? 0 })).filter(r => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 8)
  return (
    <ProPage title="Usage" subtitle="How each Pro shop uses debbit: documents made, and what the AI team did (every AI job, not only questions) with its estimated cost. Counts only, never the records themselves." onRefresh={() => void load()} error={error}>
      <div className="kpi-grid">
        <StatCard title="Sales documents (30d)" icon={<Receipt size={17} />} value={loading ? '…' : fmt(sum('sales30'))} subtext={`${fmt(sum('sales7'))} in the last 7 days`} accentColor="green" />
        <StatCard title="AI calls this month" icon={<Sparkles size={17} />} value={loading ? '…' : fmt(sum('calls'))} subtext={`every AI job · ${fmt(sum('ai'))} were questions`} accentColor="violet" />
        <StatCard title="AI cost this month" icon={<Coins size={17} />} value={loading ? '…' : usd(sum('aiUsd'))} subtext="estimate from token counts" accentColor="blue" />
      </div>
      {!loading && rows.length > 0 && <div className="duo">
        <section className="card"><div className="card-top"><div><h2>Sales documents</h2><p className="card-sub">By customer, last 30 days</p></div></div>{top('sales30').length ? <Bars rows={top('sales30')} /> : <p className="card-sub">No sales documents yet.</p>}</section>
        <section className="card"><div className="card-top"><div><h2>AI calls</h2><p className="card-sub">By customer, this month</p></div></div>{top('calls').length ? <Bars rows={top('calls')} color="var(--chart-2)" /> : <p className="card-sub">No AI calls this month.</p>}</section>
      </div>}
      <AiWorkCard work={addWork(shops.map(r => detail[r.id]?.ai_work))} note={loading ? 'Loading…' : undefined} />
      <DataTable title="By business" columns={shopCols} data={rows} loading={loading} searchPlaceholder="Search business…" rowKey={r => r.id} />
      <div style={{ height: 24 }} />
      <DataTable title={`Transport and distribution (${sides.length})`} subtitle={`Last 30 days, for customers set up as a transporter or distributor. ${reporting} of ${shops.length} customers send these figures.`} columns={sideCols} data={sides} loading={loading} searchPlaceholder="Search business…" rowKey={r => r.id} />
      <div style={{ height: 24 }} />
      <DataTable title={`AI use by month (${ai.length})`} subtitle="Last 6 months, per AI job and model" columns={aiCols} data={ai} loading={loading} searchPlaceholder="Search business, job, model…" rowKey={r => r.key} />
    </ProPage>
  )
}
