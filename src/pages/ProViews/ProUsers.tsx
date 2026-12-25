import { LogIn, UserX, Users } from 'lucide-react'
import Notice from '../../components/molecules/Notice'
import Avatar from '../../components/atoms/Avatar'
import { useNavigate } from 'react-router-dom'
import DataTable from '../../components/organisms/DataTable/DataTable'
import StatCard from '../../components/molecules/StatCard'
import StatusBadge from '../../components/atoms/StatusBadge'
import { ColumnDef, ProPerson } from '../../types'
import { ago } from '../../lib/pro'
import { billingStyles as s } from '../Billing/Billing.styles'
import { ProPage, muted, shopName, useProShops } from './shared'

type Row = ProPerson & { key: string; shop: string; business: string; accessText: string }

// Everyone who can sign in to a Pro shop, read from each site. Read-only: people are added, changed or switched off by the shop owner
// in debbit Pro (Staff and team), never from here.
export default function ProUsers() {
  const navigate = useNavigate()
  const { shops, detail, loading, error, load } = useProShops(true)
  const rows: Row[] = shops.flatMap(r => (detail[r.id]?.people ?? []).map(p => ({ ...p, key: `${r.id}:${p.email}`, shop: r.id, business: shopName(r), accessText: p.access.join(', ') })))
  const unread = shops.filter(r => !loading && !detail[r.id]?.people).map(shopName)
  const columns: ColumnDef<Row>[] = [
    { key: 'full_name', header: 'Person', width: '220px', render: r => <span className="who"><Avatar name={r.full_name || r.email} /><span>{r.full_name || r.email}<div style={{ fontSize: 12, ...muted, fontWeight: 400 }}>{r.email}</div></span></span> },
    { key: 'business', header: 'Business', width: '180px' },
    { key: 'accessText', header: 'Access', width: '200px', render: r => <>{r.debbit_staff && <StatusBadge variant="cyan">debbit staff</StatusBadge>} {r.accessText || <span style={muted}>none</span>}</> },
    { key: 'enabled', header: 'Account', width: '90px', render: r => <StatusBadge variant={r.enabled ? 'green' : 'muted'}>{r.enabled ? 'On' : 'Off'}</StatusBadge> },
    { key: 'last_sign_in', header: 'Last sign-in', width: '120px', render: r => r.last_sign_in ? ago(r.last_sign_in) : 'never' },
    { key: 'last_active', header: 'Last active', width: '120px', render: r => r.last_active ? ago(r.last_active) : '—' },
    { key: 'added', header: 'Added', width: '110px', render: r => r.added ? r.added.slice(0, 10) : '—' },
  ]
  const on = rows.filter(r => r.enabled && !r.debbit_staff)
  const recent = on.filter(r => r.last_sign_in && Date.now() - new Date(r.last_sign_in).getTime() < 7 * 864e5).length
  const never = on.filter(r => !r.last_sign_in).length
  return (
    <ProPage title="People" subtitle="Everyone who can sign in to a Pro shop. Shop owners add or switch people off in debbit Pro; nothing here changes an account." onRefresh={() => void load()} error={error}>
      {unread.length > 0 && <Notice>People could not be read for {unread.join(', ')}.</Notice>}
      <div className="kpi-grid">
        <StatCard title="Switched on" icon={<Users size={17} />} value={loading ? '…' : on.length} subtext={`accounts · ${rows.length - on.length} off or debbit staff`} accentColor="blue" />
        <StatCard title="Signed in this week" icon={<LogIn size={17} />} value={loading ? '…' : recent} subtext="in the last 7 days" accentColor="green" />
        <StatCard title="Never signed in" icon={<UserX size={17} />} value={loading ? '…' : never} subtext="may need help getting started" accentColor={never ? 'red' : 'green'} />
      </div>
      <DataTable title={`People (${rows.length})`} columns={columns} data={rows} loading={loading} searchPlaceholder="Search name, email, business…"
        rowKey={r => r.key} actions={r => <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/pro/${r.shop}`)}>Shop</button>} />
    </ProPage>
  )
}
