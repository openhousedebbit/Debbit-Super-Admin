import Notice from '../../components/molecules/Notice'
import Mark from '../../components/atoms/Mark'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import StatusBadge from '../../components/atoms/StatusBadge'
import { ProBusinessJob, ago, callProOnboard, idFromName } from '../../lib/pro'
import { COUNTRY_NOTES, KINDS, MAIN_COUNTRIES, kindLabel, kindOf, npwpOk } from '../../../supabase/functions/_shared/businessKinds'
import { COUNTRIES } from '../../../supabase/functions/_shared/countries'
import { billingStyles as s } from '../Billing/Billing.styles'

const field = { padding: '8px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', width: '100%' } as const
const label = { fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4, fontWeight: 600 } as const
const hint = { fontSize: 12, color: 'var(--text-muted)', marginTop: 4 } as const

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const OTHER_COUNTRIES = Object.keys(COUNTRIES).filter(c => !MAIN_COUNTRIES.includes(c))
const HEADINGS = [...new Set(KINDS.map(k => k.heading))]
/** The month the server uses when none is chosen (debbitOG onboarding.YEAR_START). */
const usualStart = (country: string) => country === 'India' ? '04-01' : '01-01'
const STEP_TEXT: Record<string, string> = { details: 'Details', site: 'Site', lockdown: 'Lock-down', business: 'Business', kind: 'Kind of business',
  mail: 'Account email', ai: 'AI account', owner: "Owner's login", gateway: 'Sign-in list' }
const STATUS: Record<ProBusinessJob['status'], { text: string; variant: 'amber' | 'cyan' | 'green' | 'red' }> = {
  queued: { text: 'Waiting for the server', variant: 'amber' }, running: { text: 'Setting up', variant: 'cyan' },
  done: { text: 'Ready', variant: 'green' }, failed: { text: 'Stopped', variant: 'red' } }

type Form = { name: string; shop_id: string; idTouched: boolean; country: string; kind: string; owner_name: string; owner_email: string; tax_id: string; charges_tax: boolean; year_start: string; ai: boolean; offers: string[] }
const EMPTY: Form = { name: '', shop_id: '', idTouched: false, country: '', kind: '', owner_name: '', owner_email: '', tax_id: '', charges_tax: true, year_start: '', ai: false, offers: [] }

// A new debbit Pro business in one form. The page only saves a job; the worker on the Pro server makes the site, the business,
// its kind and the owner's login (debbitOG infra/vps/new-business.sh), and reports each step here.
export default function ProNewBusiness() {
  const navigate = useNavigate()
  const [form, setForm] = useState<Form>(EMPTY)
  const [jobs, setJobs] = useState<ProBusinessJob[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [notReady, setNotReady] = useState<string | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const r = await callProOnboard<{ jobs: ProBusinessJob[] }>({ op: 'list' })
    if (r.ok) { setJobs(r.data.jobs.filter(j => !j.details.op)); setNotReady(null) } else if (r.notReady) { setNotReady(r.error) } else { setMsg({ ok: false, text: r.error }) }
  }, [])
  useEffect(() => { void load() }, [load])
  // While a job is waiting or running, look again every 10 seconds.
  const open = jobs.some(j => j.status === 'queued' || j.status === 'running')
  useEffect(() => { if (!open) return; const t = setInterval(() => void load(), 10000); return () => clearInterval(t) }, [open, load])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => {
    const next = { ...f, [k]: v }
    if (k === 'name' && !f.idTouched) next.shop_id = idFromName(v as string)
    if (k === 'shop_id') next.idTouched = true
    if (k === 'kind') next.offers = kindOf(v as string)?.on ?? []
    if (k === 'country') next.year_start = usualStart(v as string)
    return next
  })

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (form.country === 'Indonesia' && !npwpOk(form.tax_id)) { setMsg({ ok: false, text: 'An NPWP has 15 or 16 digits. Check the number, or leave it empty.' }); return }
    setBusy(true); setMsg(null)
    const { idTouched: _t, ...details } = form
    const r = await callProOnboard<{ job: ProBusinessJob }>({ op: 'create', ...details })
    if (r.ok) { setForm(EMPTY); setMsg({ ok: true, text: `${r.data.job.details.name} is queued. The server picks it up within a minute; setting it up takes about 5 to 10 minutes.` }); await load() }
    else setMsg({ ok: false, text: r.error })
    setBusy(false)
  }
  async function reveal(job: ProBusinessJob) {
    if (!window.confirm(`The owner's link for ${job.details.name} is shown once, then cleared here. Copy it and send it only to ${job.details.owner_email}. Show it now?`)) return
    const r = await callProOnboard<{ link: string }>({ op: 'reveal', id: job.id })
    if (r.ok) { setLinks(l => ({ ...l, [job.id]: r.data.link })); await load() } else { setMsg({ ok: false, text: r.error }) }
  }
  async function retry(job: ProBusinessJob) {
    const r = await callProOnboard({ op: 'retry', id: job.id })
    if (r.ok) { await load() } else { setMsg({ ok: false, text: r.error }) }
  }

  const kind = kindOf(form.kind), note = COUNTRY_NOTES[form.country]

  if (notReady) return <div className="fade-in"><h1 style={s.title}>New business</h1><Notice>{notReady}</Notice></div>

  return (
    <div className="fade-in">
      <div className="page-head" style={s.headerRow}>
        <div>
          <h1 style={s.title}>New debbit Pro business</h1>
          <p style={s.subtitle}>Fill in the business and its owner. The Pro server makes the business's own books, sets up its kind, creates the owner's login, and adds it to sign-in. You get the owner's link here when it is ready.</p>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate('/pro')}>Back to Pro customers</button>
      </div>

      <form className="card" style={{ marginBottom: 20, fontSize: 13 }} onSubmit={create}>
        <fieldset className="kinds">
          <legend>What kind of business is it?</legend>
          {HEADINGS.map(h => (
            <div key={h} role="group" aria-label={h}>
              <h3>{h}</h3>
              <div className="kinds-grid">
                {KINDS.filter(k => k.heading === h).map(k => (
                  <label key={k.key}><input type="radio" name="kind" value={k.key} required checked={form.kind === k.key} onChange={() => set('kind', k.key)} /><span><b>{k.label}</b>{k.line}</span></label>
                ))}
              </div>
            </div>
          ))}
          <p style={hint}>Restaurants, workshops and service firms have no kind of their own yet. A shop is the nearest, without tables, a kitchen screen or job cards.</p>
        </fieldset>
        {kind && kind.offers.length > 0 && (
          <div style={{ marginBottom: 16 }} role="group" aria-label="Switch on now">
            <span style={label}>Switch on now</span>
            {kind.offers.map(o => (
              <label key={o.key} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '3px 0' }}>
                <input type="checkbox" checked={form.offers.includes(o.key)} onChange={e => set('offers', e.target.checked ? [...form.offers, o.key] : form.offers.filter(x => x !== o.key))} />
                <span>{o.label} <span style={{ color: 'var(--text-muted)' }}>{o.line}</span></span>
              </label>
            ))}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
          <label><span style={label}>Business name</span><input style={field} value={form.name} required maxLength={140} onChange={e => set('name', e.target.value)} />
            <div style={hint}>As it should print on invoices.</div></label>
          <label><span style={label}>Business id</span><input style={field} value={form.shop_id} required maxLength={63} pattern="[a-z0-9][a-z0-9\-]{1,62}" onChange={e => set('shop_id', e.target.value.toLowerCase())} />
            <div style={hint}>Lowercase letters, digits and hyphens. It names the business's books and can't be changed later.</div></label>
          <label><span style={label}>Country</span><select style={field} value={form.country} required onChange={e => set('country', e.target.value)}>
              <option value="" disabled>Choose a country</option>
              <optgroup label="Our countries">{MAIN_COUNTRIES.map(c => <option key={c}>{c}</option>)}</optgroup>
              <optgroup label="Other countries">{OTHER_COUNTRIES.map(c => <option key={c}>{c}</option>)}</optgroup>
            </select>
            {form.country && <div style={hint}>Books in {COUNTRIES[form.country]}. {note?.note ?? "ERPNext's own starting accounts. No e-invoice link and no checked tax rates from debbit, so ask a local accountant."}</div>}</label>
          <label><span style={label}>Financial year starts</span><select style={field} value={form.year_start} required onChange={e => set('year_start', e.target.value)}>
              <option value="" disabled>Choose the country first</option>
              {MONTHS.map((m, i) => { const v = String(i + 1).padStart(2, '0') + '-01'; return <option key={v} value={v}>1 {m}</option> })}
            </select></label>
          <label><span style={label}>Owner's first name</span><input style={field} value={form.owner_name} required maxLength={80} onChange={e => set('owner_name', e.target.value)} /></label>
          <label><span style={label}>Owner's email</span><input style={field} type="email" value={form.owner_email} required maxLength={254} onChange={e => set('owner_email', e.target.value)} />
            <div style={hint}>They sign in with this email.</div></label>
          <label><span style={label}>{note?.tax ?? 'Tax number'} (optional)</span><input style={field} value={form.tax_id} maxLength={40} onChange={e => set('tax_id', e.target.value)} />
            {note?.example && <div style={hint}>For example {note.example}</div>}</label>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'baseline', marginTop: 16 }}>
          <input type="checkbox" checked={!form.charges_tax} onChange={e => set('charges_tax', !e.target.checked)} /> This business isn't registered for sales tax, so don't add tax to its sales. The owner can turn tax on later.
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'baseline', marginTop: 10 }}>
          <input type="checkbox" checked={form.ai} onChange={e => set('ai', e.target.checked)} /> The owner has agreed to Ask debbit (AI). It stays off until they switch it on in debbit.
        </label>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 16 }}>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create business'}</button>
          {msg && <span style={{ color: msg.ok ? 'var(--green)' : 'var(--red)' }}>{msg.text}</span>}
        </div>
      </form>

      <div className="card" style={{ fontSize: 13 }}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>Businesses being set up</div>
        {jobs.length === 0 && <div style={{ color: 'var(--text-muted)' }}>None yet. A business you create above shows here with each step.</div>}
        {jobs.map(j => (
          <div key={j.id} style={{ borderTop: '1px solid var(--border)', padding: '12px 0' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <b>{j.details.name}</b><StatusBadge variant={STATUS[j.status].variant}>{STATUS[j.status].text}</StatusBadge>
              <span style={{ color: 'var(--text-muted)' }}>{j.shop_id} · {j.details.country} · {kindLabel(j.details.kind)} · {j.details.owner_email} · asked {ago(j.created_at)} by {j.created_by}</span>
            </div>
            {j.steps.length > 0 && (
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6 }}>
                {j.steps.map(st => <span key={st.step} title={st.error}><Mark state={st.state === 'failed' ? 'bad' : st.state === 'no seed' || st.state === 'bad seed' ? 'warn' : 'ok'} /> {STEP_TEXT[st.step] ?? st.step}{st.state === 'no seed' ? ' (not set up on the server)' : ''}</span>)}
              </div>
            )}
            {j.error && <div style={{ color: 'var(--red)', marginTop: 6 }}>{j.error}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {j.status === 'done' && j.link_waiting && !links[j.id] && <button className="btn btn-primary btn-sm" onClick={() => void reveal(j)}>Show the owner's link</button>}
              {links[j.id] && <span>Owner's link (valid 72 hours, send only to {j.details.owner_email}): <input readOnly style={{ ...field, maxWidth: 420 }} value={links[j.id]} onFocus={e => e.target.select()} /></span>}
              {j.status === 'done' && !j.link_waiting && j.link_seen_by && !links[j.id] && <span style={{ color: 'var(--text-muted)' }}>Link shown to {j.link_seen_by} {ago(j.link_seen_at)}.</span>}
              {(j.status === 'failed' || (j.status === 'done' && !j.link_waiting)) && <button className="btn btn-ghost btn-sm" onClick={() => void retry(j)}>{j.status === 'failed' ? 'Try again' : 'New owner link'}</button>}
              {j.status === 'done' && <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/pro/${j.shop_id}`)}>Open customer</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
