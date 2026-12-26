import { RefreshCw } from 'lucide-react'
import Notice from '../../components/molecules/Notice'
import React, { useCallback, useEffect, useState } from 'react'
import StatusBadge from '../../components/atoms/StatusBadge'
import { TeamMember, ago, callTeam } from '../../lib/pro'
import { billingStyles as s } from '../Billing/Billing.styles'

const field = { padding: '8px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', width: '100%' } as const
const label = { fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4, fontWeight: 600 } as const

// Who can sign in to Super Admin. Adding someone makes their sign-in with a one-time password, shown here once; they choose their own
// password the first time they sign in. Shop owners and staff are not added here: a new business and its owner come from New business.
export default function Team() {
  const [team, setTeam] = useState<TeamMember[]>([])
  const [me, setMe] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ full_name: '', email: '' })
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState<{ email: string; password: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const r = await callTeam<{ team: TeamMember[]; me: string }>({ op: 'list' })
    if (r.ok) { setTeam(r.data.team); setMe(r.data.me); setError(null) } else setError(r.error)
    setLoading(false)
  }, [])
  useEffect(() => { void load() }, [load])

  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null); setShown(null)
    const r = await callTeam<{ member: TeamMember; password: string }>({ op: 'add', ...form })
    if (r.ok) { setShown({ email: r.data.member.email, password: r.data.password }); setForm({ full_name: '', email: '' }); await load() }
    else setMsg({ ok: false, text: r.error })
    setBusy(false)
  }
  async function toggle(m: TeamMember) {
    if (m.is_active && !window.confirm(`Switch off ${m.full_name || m.email}? They are signed out and can't sign in until switched on again.`)) return
    const r = await callTeam({ op: 'set_active', id: m.id, active: !m.is_active })
    setMsg(r.ok ? { ok: true, text: `${m.full_name || m.email} is switched ${m.is_active ? 'off' : 'on'}.` } : { ok: false, text: r.error })
    await load()
  }
  async function reset(m: TeamMember) {
    if (!window.confirm(`Give ${m.full_name || m.email} a new one-time password? Their current password stops working.`)) return
    const r = await callTeam<{ password: string }>({ op: 'reset', id: m.id })
    if (r.ok) { setShown({ email: m.email, password: r.data.password }); setMsg(null); await load() } else setMsg({ ok: false, text: r.error })
  }

  return (
    <div className="fade-in">
      <div className="page-head" style={s.headerRow}>
        <div>
          <h1 style={s.title}>Team</h1>
          <p style={s.subtitle}>The people who can sign in to Super Admin. To add a new customer business and its owner, use New business.</p>
        </div>
        <button className="btn btn-ghost" onClick={() => void load()}><RefreshCw size={15} aria-hidden />Refresh</button>
      </div>

      <form className="card" style={{ marginBottom: 20, fontSize: 13 }} onSubmit={add}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>Add a person</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, alignItems: 'end' }}>
          <label><span style={label}>Name</span><input style={field} value={form.full_name} required maxLength={120} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} /></label>
          <label><span style={label}>Email</span><input style={field} type="email" value={form.email} required maxLength={254} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></label>
          <div><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add to team'}</button></div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>They get full access to every customer's records in this panel. They choose their own password the first time they sign in.</div>
      </form>

      {shown && (
        <div className="card" style={{ marginBottom: 20, fontSize: 13, borderColor: 'var(--green)' }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>One-time password for {shown.email}</div>
          <div style={{ marginBottom: 8 }}>Send it to them privately with this page's address. It is shown only now; they must change it when they first sign in.</div>
          <input readOnly style={{ ...field, maxWidth: 320, fontFamily: 'monospace', fontSize: 15 }} value={shown.password} onFocus={e => e.target.select()} />
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 8 }} onClick={() => void navigator.clipboard?.writeText(shown.password)}>Copy</button>
        </div>
      )}
      {msg && <div className="card" style={{ marginBottom: 16, fontSize: 13, color: msg.ok ? 'var(--green)' : 'var(--red)' }}>{msg.text}</div>}
      {error && <Notice>{error}</Notice>}

      <div className="card" style={{ fontSize: 13 }}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>Team ({loading ? '…' : team.length})</div>
        {!loading && team.length === 0 && !error && <div style={{ color: 'var(--text-muted)' }}>Nobody yet.</div>}
        {team.map(m => (
          <div key={m.id} style={{ borderTop: '1px solid var(--border)', padding: '12px 0', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <b>{m.full_name || m.email}</b> {m.email === me && <span style={{ color: 'var(--text-muted)' }}>(you)</span>}
              <div style={{ color: 'var(--text-muted)', fontSize: 12, overflowWrap: 'anywhere' }}>{m.email}</div>
            </div>
            <StatusBadge variant={m.is_active ? 'green' : 'muted'}>{m.is_active ? 'Can sign in' : 'Switched off'}</StatusBadge>
            {m.must_change_password && m.is_active && <StatusBadge variant="amber">Hasn't set a password</StatusBadge>}
            <span style={{ color: 'var(--text-muted)', fontSize: 12, flex: '0 1 220px' }}>Last here {m.last_seen_at ? ago(m.last_seen_at) : 'never'} · added {m.created_at.slice(0, 10)}{m.added_by ? ` by ${m.added_by}` : ''}</span>
            {m.email !== me && (
              <span style={{ display: 'flex', gap: 8 }}>
                {m.is_active && <button className="btn btn-ghost btn-sm" onClick={() => void reset(m)}>New password</button>}
                <button className="btn btn-ghost btn-sm" onClick={() => void toggle(m)}>{m.is_active ? 'Switch off' : 'Switch on'}</button>
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
