import { supabase } from './supabase'

// Every Pro read goes through the admin-pro Edge Function, which checks super_admins and holds the Pro gateway key.
export type ProStep = 'secrets' | 'unreachable' | 'gateway_off' | 'key'
export type ProResult<T> = { ok: true; data: T } | { ok: false; error: string; notConnected?: boolean; step?: ProStep }

// Reads from the Pro server are kept for a minute and shared between pages, so moving around the panel doesn't wait on the
// server again and two cards asking at once share one request. The Refresh buttons clear it (clearProCache) for fresh figures.
const CACHE_MS = 60_000
const cache = new Map<string, { at: number; value: Promise<ProResult<unknown>> }>()
export function clearProCache() { cache.clear() }

export async function callPro<T>(op: 'shops' | 'shop' | 'health' | 'trend', id?: string): Promise<ProResult<T>> {
  const key = `${op}:${id ?? ''}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<ProResult<T>>
  const value = readPro<T>(op, id)
  cache.set(key, { at: Date.now(), value })
  // Failures are not kept: the next look asks again.
  void value.then(r => { if (!r.ok && cache.get(key)?.value === value) cache.delete(key) })
  return value
}

async function readPro<T>(op: 'shops' | 'shop' | 'health' | 'trend', id?: string): Promise<ProResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string; notConnected?: boolean; step?: ProStep } & T>('admin-pro', { body: { op, id } })
    if (error || !data?.ok) {
      // A non-2xx answer (gateway refused the key, did not answer) carries its sentence in the body; supabase-js puts the response on error.context.
      let body: { error?: string; notConnected?: boolean; step?: ProStep } | null | undefined = data
      const ctx = (error as { context?: Response } | null)?.context
      if (!body?.error && ctx && typeof ctx.json === 'function') body = await ctx.json().catch(() => null)
      return { ok: false, error: body?.error || error?.message || 'Could not reach debbit Pro', notConnected: !!body?.notConnected, step: body?.step }
    }
    return { ok: true, data: data as T }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not reach debbit Pro' }
  }
}

export const PROBLEM_TEXT: Record<string, string> = {
  no_reader: 'No admin reader account on this site yet',
  reader_refused: 'The site refused the admin reader',
  unreachable: 'Site not reachable',
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms)) return '—'
  const h = Math.floor(ms / 3600000)
  if (h < 1) return 'within the hour'
  if (h < 48) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString())

// Rough Claude cost per million tokens (USD), for an estimate only; the real bill is Anthropic's. Unknown models are left out.
const PRICE: { match: RegExp; input: number; output: number }[] = [
  { match: /haiku/i, input: 1, output: 5 },
  { match: /sonnet/i, input: 3, output: 15 },
  { match: /opus/i, input: 5, output: 25 },
]
export function estimateUsd(model: string, input: number, output: number, cacheRead = 0, cacheWrite = 0): number | null {
  const p = PRICE.find(x => x.match.test(model))
  if (!p) return null
  return (input * p.input + output * p.output + cacheRead * p.input * 0.1 + cacheWrite * p.input * 1.25) / 1_000_000
}

// Paid or not, through the admin-pro-billing Edge Function (super_admins checked there). notReady: the migration is not applied yet.
export type BillingResult<T> = { ok: true; data: T } | { ok: false; error: string; notReady?: boolean }

export async function callProBilling<T>(body: Record<string, unknown>): Promise<BillingResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string; notReady?: boolean } & T>('admin-pro-billing', { body })
    if (error || !data?.ok) {
      // A 400 carries a plain sentence in the body; supabase-js puts the response on error.context.
      let message = data?.error
      const ctx = (error as { context?: Response } | null)?.context
      if (!message && ctx && typeof ctx.json === 'function') message = await ctx.json().then((b: { error?: string }) => b?.error).catch(() => undefined)
      return { ok: false, error: message || error?.message || 'Could not reach the payments store', notReady: !!data?.notReady }
    }
    return { ok: true, data: data as T }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not reach the payments store' }
  }
}

export const METHOD_TEXT: Record<string, string> = { cash: 'Cash', mobile_money: 'Mobile money', bank_transfer: 'Bank transfer', card: 'Card', other: 'Other' }

export type PaidState = { label: string; variant: 'green' | 'amber' | 'red' | 'muted' | 'cyan'; rank: number }

/** Paid, due soon (7 days or less), overdue, on trial, or not set. Dates are whole days in UTC, as stored. */
export function paidState(sub: { paid_until: string | null; trial_ends: string | null } | null | undefined, today = new Date().toISOString().slice(0, 10)): PaidState {
  const days = (d: string) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000)
  if (sub?.paid_until && days(sub.paid_until) >= 0) {
    const left = days(sub.paid_until)
    return left <= 7 ? { label: left === 0 ? 'Due today' : `Due in ${left}d`, variant: 'amber', rank: 2 } : { label: `Paid to ${sub.paid_until}`, variant: 'green', rank: 4 }
  }
  if (sub?.trial_ends && days(sub.trial_ends) >= 0) return { label: `Trial to ${sub.trial_ends}`, variant: 'cyan', rank: 3 }
  if (sub?.paid_until) return { label: `Overdue ${-days(sub.paid_until)}d`, variant: 'red', rank: 0 }
  if (sub?.trial_ends) return { label: 'Trial ended', variant: 'red', rank: 0 }
  return { label: 'Not set', variant: 'muted', rank: 1 }
}

/** The day before the same date next month(s): a payment made on 7 Nov for one month covers until 6 Dec. */
export function addMonths(from: string, months: number): string {
  const d = new Date(from + 'T00:00:00Z')
  const day = d.getUTCDate()
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  // 31 Jan + 1 month: February has no 31st, so it covers to its last day rather than the day before.
  if (day > last) d.setUTCDate(last)
  else { d.setUTCDate(day); d.setUTCDate(d.getUTCDate() - 1) }
  return d.toISOString().slice(0, 10)
}

// Customer records (card, notes, change log), through the admin-pro-crm Edge Function (super_admins checked there).
export async function callProCrm<T>(body: Record<string, unknown>): Promise<BillingResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string; notReady?: boolean } & T>('admin-pro-crm', { body })
    if (error || !data?.ok) {
      let message = data?.error
      const ctx = (error as { context?: Response } | null)?.context
      if (!message && ctx && typeof ctx.json === 'function') message = await ctx.json().then((b: { error?: string }) => b?.error).catch(() => undefined)
      return { ok: false, error: message || error?.message || 'Could not reach the customer records', notReady: !!data?.notReady }
    }
    return { ok: true, data: data as T }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not reach the customer records' }
  }
}

export const STAGE_TEXT: Record<string, { label: string; variant: PaidState['variant'] }> = {
  trial: { label: 'Trial', variant: 'cyan' }, onboarding: { label: 'Onboarding', variant: 'amber' }, live: { label: 'Live', variant: 'green' },
  paused: { label: 'Paused', variant: 'muted' }, left: { label: 'Left', variant: 'red' },
}
export const CONSENT_TEXT: Record<string, string> = { not_asked: 'Not asked yet', asked: 'Asked, waiting', agreed: 'Agreed', refused: 'Said no' }
export const NOTE_KIND_TEXT: Record<string, string> = { note: 'Note', call: 'Call', visit: 'Visit', email: 'Email', issue: 'Issue', training: 'Training' }

// New business jobs, through the admin-pro-onboard Edge Function (super_admins checked there). The VPS worker runs each one.
export type ProJobStep = { step: string; state: string; error?: string }
export type ProBusinessJob = { id: string; shop_id: string; status: 'queued' | 'running' | 'done' | 'failed'; steps: ProJobStep[]; error: string | null
  details: { name: string; country: string; kind: string; owner_email: string; owner_name: string; tax_id: string; ai: boolean; offers?: string[]; op?: 'kind' }
  registry: { site: string } | null; link_waiting: boolean; link_seen_by: string | null; link_seen_at: string | null; attempts: number
  created_by: string; created_at: string; claimed_at: string | null; finished_at: string | null }

export async function callProOnboard<T>(body: Record<string, unknown>): Promise<BillingResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string; notReady?: boolean } & T>('admin-pro-onboard', { body })
    if (error || !data?.ok) {
      let message = data?.error
      const ctx = (error as { context?: Response } | null)?.context
      if (!message && ctx && typeof ctx.json === 'function') message = await ctx.json().then((b: { error?: string }) => b?.error).catch(() => undefined)
      return { ok: false, error: message || error?.message || 'Could not reach the New business service', notReady: !!data?.notReady }
    }
    return { ok: true, data: data as T }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not reach the New business service' }
  }
}

/** A business id from its name: lowercase words joined by hyphens, at most 40 characters. */
export function idFromName(name: string): string {
  return name.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}

// The team who can sign in to this panel, through the admin-team Edge Function (super_admins checked there).
export type TeamMember = { id: string; email: string; full_name: string | null; is_active: boolean; added_by: string | null; created_at: string; last_seen_at: string | null; must_change_password: boolean }

export async function callTeam<T>(body: Record<string, unknown>): Promise<BillingResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string } & T>('admin-team', { body })
    if (error || !data?.ok) {
      let message = data?.error
      const ctx = (error as { context?: Response } | null)?.context
      if (!message && ctx && typeof ctx.json === 'function') message = await ctx.json().then((b: { error?: string }) => b?.error).catch(() => undefined)
      return { ok: false, error: message || error?.message || 'Could not reach the team list' }
    }
    return { ok: true, data: data as T }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not reach the team list' }
  }
}
