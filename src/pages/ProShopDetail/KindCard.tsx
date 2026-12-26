import { useCallback, useEffect, useState } from 'react'
import StatusBadge from '../../components/atoms/StatusBadge'
import { ProBusinessJob, ago, callProOnboard, clearProCache } from '../../lib/pro'
import { KINDS, kindLabel, kindOf } from '../../../supabase/functions/_shared/businessKinds'

const muted = { color: 'var(--text-muted)' }
const field = { padding: '6px 8px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', width: '100%', maxWidth: 360 } as const
const label = { fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 } as const
const STATUS: Record<ProBusinessJob['status'], { text: string; variant: 'amber' | 'cyan' | 'green' | 'red' }> = {
  queued: { text: 'Waiting for the server', variant: 'amber' }, running: { text: 'Changing', variant: 'cyan' }, done: { text: 'Changed', variant: 'green' }, failed: { text: 'Not changed', variant: 'red' } }

// What kind of business each one is, and the only place to change it: debbit Pro shows it but has no button for it.
// type: null = not chosen, undefined = this site does not say yet (its server is on an older version).
export default function KindCard({ shopId, businesses }: { shopId: string; businesses: { name: string; type?: string | null }[] }) {
  const [jobs, setJobs] = useState<ProBusinessJob[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [kind, setKind] = useState('')
  const [offers, setOffers] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await callProOnboard<{ jobs: ProBusinessJob[] }>({ op: 'list' })
    if (r.ok) setJobs(r.data.jobs.filter(j => j.shop_id === shopId && j.details.op === 'kind'))
  }, [shopId])
  useEffect(() => { void load() }, [load])
  const open = jobs.some(j => j.status === 'queued' || j.status === 'running')
  useEffect(() => { if (!open) return; const t = setInterval(() => void load(), 10000); return () => { clearInterval(t); clearProCache() } }, [open, load])

  const pack = kindOf(kind)
  const start = (name: string, now?: string | null) => { setEditing(name); setKind(now ?? ''); setOffers([]); setError(null) }

  async function save(e: React.FormEvent, now?: string | null) {
    e.preventDefault()
    if (!editing || !pack) return
    if (!window.confirm(`Change ${editing} ${now ? `from ${kindLabel(now)} ` : ''}to ${pack.label}? Everyone there gets that kind's menus the next time they open debbit. Nothing they recorded is removed.`)) return
    setBusy(true); setError(null)
    const r = await callProOnboard<{ job: ProBusinessJob }>({ op: 'kind', shop_id: shopId, business: editing, kind, offers })
    if (r.ok) { setEditing(null); await load() } else setError(r.error)
    setBusy(false)
  }

  return (
    <div className="card" style={{ marginBottom: 20, fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>Kind of business</div>
      <div style={{ fontSize: 12, ...muted, marginBottom: 10 }}>It decides which screens lead the shop's menus. Only debbit can change it, here. The shop can't.</div>
      {businesses.map(b => {
        const job = jobs.find(j => j.details.name === b.name)
        const waiting = job && (job.status === 'queued' || job.status === 'running')
        // The shop's own figures can be a minute old, so a change that just finished is said from the job.
        const now = job?.status === 'done' && (b.type === undefined || (job.finished_at ?? '') > new Date(Date.now() - 300000).toISOString()) ? job.details.kind : b.type
        return (
          <div key={b.name} style={{ padding: '6px 0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'center' }}>
              <span>{businesses.length > 1 && <span style={muted}>{b.name} · </span>}<b>{now === undefined ? 'Shown after this site is updated' : now ? kindLabel(now) : 'Not chosen'}</b></span>
              {job && (waiting || job.status === 'failed') && <StatusBadge variant={STATUS[job.status].variant}>{STATUS[job.status].text}</StatusBadge>}
              {editing !== b.name && !waiting && <button className="btn btn-sm" onClick={() => start(b.name, now)}>Change kind of business</button>}
              {job && <span style={{ fontSize: 12, ...muted }}>{waiting ? `To ${kindLabel(job.details.kind)}, asked` : job.status === 'done' ? `Set to ${kindLabel(job.details.kind)}` : `${kindLabel(job.details.kind)} asked for`} {ago(job.created_at)} by {job.created_by}</span>}
            </div>
            {job?.status === 'failed' && job.error && <div role="alert" style={{ color: 'var(--red)', marginTop: 4 }}>{job.error}</div>}
            {editing === b.name && (
              <form onSubmit={e => void save(e, now)} style={{ marginTop: 10 }}>
                <label><span style={label}>New kind of business</span>
                  <select style={field} value={kind} required onChange={e => { setKind(e.target.value); setOffers(kindOf(e.target.value)?.on ?? []) }}>
                    <option value="" disabled>Choose a kind</option>
                    {KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
                  </select></label>
                {pack && <div style={{ fontSize: 12, ...muted, marginTop: 4 }}>{pack.line}</div>}
                {pack && pack.offers.length > 0 && <div role="group" aria-label="Switch on now" style={{ marginTop: 10 }}>
                  <span style={label}>Switch on now (a switch that is already on stays on)</span>
                  {pack.offers.map(o => <label key={o.key} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '3px 0' }}>
                    <input type="checkbox" checked={offers.includes(o.key)} onChange={e => setOffers(x => e.target.checked ? [...x, o.key] : x.filter(k => k !== o.key))} />
                    <span>{o.label} <span style={muted}>{o.line}</span></span></label>)}
                </div>}
                <p style={{ margin: '10px 0' }}>Products, customers, bills and switches already on all stay. Screens the new kind never uses leave the menus.</p>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button className="btn btn-primary" type="submit" disabled={busy || !kind || (kind === now && !offers.length)}>{busy ? 'Saving…' : 'Change kind'}</button>
                  <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
                  {error && <span role="alert" style={{ color: 'var(--red)' }}>{error}</span>}
                </div>
              </form>
            )}
          </div>
        )
      })}
    </div>
  )
}
