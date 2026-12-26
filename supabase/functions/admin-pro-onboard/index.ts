// =============================================================================
// debbit OS Super Admin Portal · New debbit Pro business
//
// A super admin asks for a new business; this saves one job (migration 20261130180000_pro_business_jobs.sql). A worker on the Pro
// VPS picks it up through pro-onboard-worker and runs debbitOG infra/vps/new-business.sh. Nothing here reaches the server itself.
// It also starts the customer card (pro_customers, stage "onboarding") when the business has none yet, and logs every change.
//
// Body: {op:'list'} | {op:'create', shop_id, name, country, kind, owner_email, owner_name, tax_id?, ai?, offers?,
//          charges_tax? (false: "We don't charge tax"), year_start? ('MM-01', the month the financial year starts)}
//       | {op:'kind', shop_id, business, kind, offers?}: change what kind of business an existing one is. The page is the only place that can:
//         debbit Pro itself has no such button (owner, 26 Dec 2026). The site comes from the Pro gateway, never from the page.
//       | {op:'reveal', id} (the owner's link, once) | {op:'retry', id} (a failed job, again)
// =============================================================================
import { CORS_HEADERS, json, requireSuperAdmin, AuthzError } from '../_shared/authz.ts'
import { kindOf, npwpOk } from '../_shared/businessKinds.ts'
import { COUNTRIES } from '../_shared/countries.ts'

const SHOP_ID = /^[a-z0-9][a-z0-9-]{1,62}$/
const SITE = /^[a-z0-9][a-z0-9.-]{0,199}$/
const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const YEAR_START = /^(0[1-9]|1[0-2])-01$/
const NOT_READY = 'The New business table is not in the database yet. Apply migration 20261130180000_pro_business_jobs.sql first.'
// What the list may show: never the owner's link itself, only whether one is waiting to be seen.
const LIST = 'id, shop_id, details, status, steps, error, registry, link_seen_by, link_seen_at, attempts, created_by, created_at, claimed_at, finished_at'

class Bad extends Error {}
const text = (v: unknown, max: number, what: string, required = true): string => {
  if ((v === undefined || v === null || v === '') && !required) return ''
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[\u0000-\u001f]/.test(v)) throw new Bad(`Check the ${what}.`)
  return v.trim()
}

function checkKind(b: Record<string, unknown>) {
  const kind = text(b.kind, 20, 'kind of business')
  const pack = kindOf(kind)
  if (!pack) throw new Bad('Choose the kind of business from the list.')
  if (b.offers === undefined || b.offers === null) return { kind, offers: undefined }
  if (!Array.isArray(b.offers) || !b.offers.every(o => typeof o === 'string' && pack.offers.some(x => x.key === o))) throw new Bad('Choose only the switches this kind of business offers.')
  return { kind, offers: [...new Set(b.offers as string[])] }
}

/** One existing business, as the Pro gateway knows it: the site it lives on and the names of the businesses there. */
async function proShop(id: string, email: string): Promise<{ site: string; names: string[] }> {
  const base = (Deno.env.get('PRO_GATEWAY_URL') || 'https://pro-gateway.onrender.com').trim().replace(/\/+$/, '')
  const key = (Deno.env.get('PRO_ADMIN_KEY') ?? '').trim()
  if (!/^(https:\/\/[A-Za-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(base) || key.length < 32) throw new Bad('debbit Pro is not connected yet. See Site health.')
  const r = await fetch(`${base}/api/admin/v1/shops/${id}`, { headers: { Authorization: `Bearer ${key}`, 'X-Debbit-Admin': email, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(25000) }).catch(() => null)
  if (r?.status === 404) throw new Bad('No such Pro customer.')
  const d = r?.ok ? await r.json().catch(() => null) : null
  if (!d) throw new Bad('debbit Pro did not answer. Try again in a minute.')
  // deno-lint-ignore no-explicit-any
  const names = Array.isArray(d.figures?.businesses) ? d.figures.businesses.map((x: any) => x?.name).filter((n: unknown) => typeof n === 'string') : []
  if (typeof d.site !== 'string' || !SITE.test(d.site) || !names.length) throw new Bad("This customer's server did not answer, so nothing was changed. Try again later.")
  return { site: d.site, names }
}

export function checkDetails(b: Record<string, unknown>) {
  const shop_id = text(b.shop_id, 63, 'business id').toLowerCase()
  if (!SHOP_ID.test(shop_id)) throw new Bad('The business id is lowercase letters, digits and hyphens, for example kerala-gas.')
  const { kind, offers } = checkKind(b)
  // Checked here because the server would only refuse them after the books are made.
  const country = text(b.country, 60, 'country')
  if (!Object.hasOwn(COUNTRIES, country)) throw new Bad('Choose the country from the list.')
  const tax_id = text(b.tax_id, 40, 'tax number', false)
  if (country === 'Indonesia' && !npwpOk(tax_id)) throw new Bad('An NPWP has 15 or 16 digits. Check the number, or leave it empty.')
  if (b.year_start !== undefined && b.year_start !== null && b.year_start !== '' && (typeof b.year_start !== 'string' || !YEAR_START.test(b.year_start))) throw new Bad('Choose the month the financial year starts.')
  const owner_email = text(b.owner_email, 254, "owner's email").toLowerCase()
  if (!EMAIL.test(owner_email)) throw new Bad("Check the owner's email.")
  return {
    shop_id, kind, owner_email, offers,
    name: text(b.name, 140, 'business name'),
    country,
    owner_name: text(b.owner_name, 80, "owner's first name"),
    tax_id,
    charges_tax: b.charges_tax !== false,
    // The server takes a full date and works out the year that covers today from its day and month.
    ...(b.year_start ? { year_start: `${new Date().getUTCFullYear()}-${b.year_start}` } : {}),
    ai: b.ai === true,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405)
  // deno-lint-ignore no-explicit-any
  let email: string, supabase: any
  try {
    ;({ email, supabase } = await requireSuperAdmin(req))
  } catch (e) {
    const err = e as AuthzError
    return json({ ok: false, error: err.message }, err.status ?? 500)
  }
  const log = (action: string, target: string, detail: Record<string, unknown>) =>
    supabase.from('super_admin_log').insert({ admin_email: email, action, target, detail })
  const body = await req.json().catch(() => ({}))
  try {
    if (body?.op === 'list') {
      const { data, error } = await supabase.from('pro_business_jobs').select(LIST + ', owner_link').order('created_at', { ascending: false }).limit(50)
      if (error) return json({ ok: false, notReady: true, error: NOT_READY }, 200)
      // deno-lint-ignore no-explicit-any
      return json({ ok: true, jobs: (data ?? []).map(({ owner_link, ...j }: any) => ({ ...j, link_waiting: !!owner_link })) })
    }
    if (body?.op === 'create') {
      const d = checkDetails(body)
      const { data: open } = await supabase.from('pro_business_jobs').select('id').eq('shop_id', d.shop_id).in('status', ['queued', 'running']).limit(1)
      if (open?.length) throw new Bad('This business is already being set up.')
      const { data: done } = await supabase.from('pro_business_jobs').select('id').eq('shop_id', d.shop_id).eq('status', 'done').is('details->>op', null).limit(1)
      if (done?.length) throw new Bad('A business with this id was already set up. Choose another id.')
      const { data, error } = await supabase.from('pro_business_jobs').insert({ shop_id: d.shop_id, details: d, created_by: email }).select(LIST).single()
      if (error) return json({ ok: false, notReady: error.code === '42P01', error: error.code === '42P01' ? NOT_READY : 'The job could not be saved. Try again.' }, 200)
      // The customer card, when this business has none yet (an existing card is never overwritten). Optional: the table may be missing.
      await supabase.from('pro_customers').upsert({ shop_id: d.shop_id, business_name: d.name, owner_name: d.owner_name, owner_email: d.owner_email,
        country: d.country, industry: kindOf(d.kind)?.label ?? d.kind, stage: 'onboarding', ai_consent: d.ai ? 'agreed' : 'not_asked', updated_by: email },
        { onConflict: 'shop_id', ignoreDuplicates: true })
      await log('pro_business_create', d.shop_id, { job: data.id, name: d.name, country: d.country, kind: d.kind, offers: d.offers ?? null, charges_tax: d.charges_tax, ai: d.ai })
      return json({ ok: true, job: { ...data, link_waiting: false } })
    }
    if (body?.op === 'kind') {
      const shop_id = text(body.shop_id, 63, 'business id')
      if (!SHOP_ID.test(shop_id)) throw new Bad('Unknown customer.')
      const { kind, offers } = checkKind(body)
      const { data: open } = await supabase.from('pro_business_jobs').select('id').eq('shop_id', shop_id).in('status', ['queued', 'running']).limit(1)
      if (open?.length) throw new Bad('The server is already working on this customer. Try again when it is done.')
      const { site, names } = await proShop(shop_id, email)
      const name = text(body.business, 140, 'business')
      if (!names.includes(name)) throw new Bad('This customer has no business with that name.')
      const details = { op: 'kind', name, site, kind, offers: offers ?? [] }
      const { data, error } = await supabase.from('pro_business_jobs').insert({ shop_id, details, created_by: email }).select(LIST).single()
      if (error) return json({ ok: false, notReady: error.code === '42P01', error: error.code === '42P01' ? NOT_READY : 'The change could not be saved. Try again.' }, 200)
      await log('pro_business_kind', shop_id, { job: data.id, name, kind, offers: details.offers })
      return json({ ok: true, job: { ...data, link_waiting: false } })
    }
    if (body?.op === 'reveal' || body?.op === 'retry') {
      if (typeof body.id !== 'string' || !UUID.test(body.id)) throw new Bad('Unknown job.')
      const { data: job } = await supabase.from('pro_business_jobs').select('id, shop_id, status, owner_link, details').eq('id', body.id).maybeSingle()
      if (!job) throw new Bad('Unknown job.')
      if (body.op === 'reveal') {
        if (!job.owner_link) throw new Bad('The link was already shown once, or is not ready. Run the job again for a new link.')
        // Shown once: cleared in the same update that records who saw it, and only if nobody took it in between.
        const { data: taken } = await supabase.from('pro_business_jobs').update({ owner_link: null, link_seen_by: email, link_seen_at: new Date().toISOString() })
          .eq('id', job.id).eq('owner_link', job.owner_link).select('id')
        if (!taken?.length) throw new Bad('The link was already shown once.')
        await log('pro_business_link_seen', job.shop_id, { job: job.id })
        return json({ ok: true, link: job.owner_link })
      }
      if (job.status !== 'failed' && !(job.status === 'done' && !job.owner_link && job.details?.op !== 'kind')) throw new Bad('Only a failed job, or a finished one whose link was used, can be run again.')
      const { error } = await supabase.from('pro_business_jobs').update({ status: 'queued', error: null, finished_at: null }).eq('id', job.id).eq('status', job.status)
      if (error) throw new Bad('This business is already being set up.')
      await log('pro_business_retry', job.shop_id, { job: job.id })
      return json({ ok: true })
    }
    return json({ ok: false, error: 'Unknown request' }, 400)
  } catch (e) {
    if (e instanceof Bad) return json({ ok: false, error: e.message }, 400)
    return json({ ok: false, error: 'Something went wrong. Nothing was changed.' }, 500)
  }
})
