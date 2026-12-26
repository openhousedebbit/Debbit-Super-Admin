// =============================================================================
// debbit OS Super Admin Portal · New business worker door
//
// The only caller is the worker on the debbit Pro VPS (debbitOG infra/vps/onboard-worker.sh). It has no Supabase login: it sends its
// own key (Edge Function secret PRO_ONBOARD_WORKER_KEY, the same value as on the VPS), which can do exactly two things:
//   {op:'claim'}  take the oldest queued job (pro_claim_business_job), answering {job:{id, shop_id, details}} or {job:null}
//   {op:'finish', id, ok, steps, error?, registry?, link?}  record how a running job ended
// It cannot list, create, read links or touch any other table. Deploy with JWT verification off (the key is the check):
//   supabase functions deploy pro-onboard-worker --no-verify-jwt
// =============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const STEP = /^[a-z]{2,20}$/
const STATES = ['made', 'have', 'unchanged', 'no seed', 'bad seed', 'failed']
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

async function digest(value: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
}
async function sameKey(given: string, expected: string) {
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export function checkFinish(b: Record<string, unknown>, shopId: string) {
  const steps = Array.isArray(b.steps) ? b.steps.slice(0, 20).flatMap(s => {
    if (!s || typeof s !== 'object') return []
    const { step, state, error } = s as Record<string, unknown>
    if (typeof step !== 'string' || !STEP.test(step) || typeof state !== 'string' || !STATES.includes(state)) return []
    return [{ step, state, ...(typeof error === 'string' && error ? { error: error.slice(0, 300) } : {}) }]
  }) : []
  const ok = b.ok === true
  const link = typeof b.link === 'string' && ok ? b.link : null
  if (link && !(/^https:\/\/[A-Za-z0-9.:-]+\/#set-password=[A-Za-z0-9]+&shop=[a-z0-9-]+$/.test(link) && link.endsWith('&shop=' + shopId))) throw new Error('bad link')
  const r = b.registry as Record<string, unknown> | undefined
  const registry = ok && r && typeof r === 'object' && r.id === shopId && typeof r.site === 'string' && /^[a-z0-9][a-z0-9.-]{0,199}$/.test(r.site)
    ? { id: shopId, site: r.site, status: r.status === 'suspended' ? 'suspended' : 'active', ai: r.ai === true } : null
  return { status: ok ? 'done' : 'failed', steps, registry, owner_link: link, error: ok ? null : (typeof b.error === 'string' ? b.error.slice(0, 600) : 'The setup stopped. See the steps.') }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply({ ok: false }, 405)
  const expected = Deno.env.get('PRO_ONBOARD_WORKER_KEY') ?? ''
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (expected.length < 32 || !given || !(await sameKey(given, expected))) return reply({ ok: false }, 403)
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!, { auth: { persistSession: false } })
  const body = await req.json().catch(() => ({}))
  try {
    if (body?.op === 'claim') {
      const { data, error } = await supabase.rpc('pro_claim_business_job')
      if (error) return reply({ ok: false, error: 'not ready' }, 503)
      const job = Array.isArray(data) ? data[0] : null
      return reply({ ok: true, job: job ? { id: job.id, shop_id: job.shop_id, details: job.details } : null })
    }
    if (body?.op === 'finish' && typeof body.id === 'string' && UUID.test(body.id)) {
      const { data: job } = await supabase.from('pro_business_jobs').select('id, shop_id, status').eq('id', body.id).maybeSingle()
      if (!job || job.status !== 'running') return reply({ ok: false, error: 'not running' }, 409)
      let out
      try { out = checkFinish(body, job.shop_id) } catch { return reply({ ok: false, error: 'bad report' }, 400) }
      const { error } = await supabase.from('pro_business_jobs').update({ ...out, finished_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'running')
      if (error) return reply({ ok: false, error: 'not saved' }, 503)
      return reply({ ok: true })
    }
    return reply({ ok: false }, 400)
  } catch {
    return reply({ ok: false }, 500)
  }
})
