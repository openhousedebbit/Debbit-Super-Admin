// =============================================================================
// debbit Super Admin · the team who can sign in to this panel
//
// Only a signed-in super admin reaches it (requireSuperAdmin). Adding someone creates their sign-in with a one-time password that is
// shown once to the person who added them; they must choose their own password at first sign-in. Nobody can switch themselves off,
// and the database refuses to switch off the last active super admin. Every change goes to super_admin_log.
//
// Body: {op:'me'} | {op:'password_changed'} | {op:'list'} | {op:'add', email, full_name}
//       | {op:'set_active', id, active} | {op:'reset', id}
// =============================================================================
import { CORS_HEADERS, json, requireSuperAdmin, AuthzError } from '../_shared/authz.ts'

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
class Bad extends Error {}

// 16 characters without look-alikes (no 0/O, 1/l/I), easy to read out over the phone.
function tempPassword(): string {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => abc[b % abc.length]).join('')
}

// deno-lint-ignore no-explicit-any
async function findUser(supabase: any, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error('auth list failed')
    // deno-lint-ignore no-explicit-any
    const hit = data.users.find((u: any) => (u.email ?? '').toLowerCase() === email)
    if (hit) return hit
    if (data.users.length < 200) return null
  }
  return null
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
  const me = email.toLowerCase()
  const log = (action: string, target: string, detail: Record<string, unknown> = {}) =>
    supabase.from('super_admin_log').insert({ admin_email: me, action, target, detail })
  const body = await req.json().catch(() => ({}))
  try {
    if (body?.op === 'me') {
      const { data } = await supabase.from('super_admins').update({ last_seen_at: new Date().toISOString() }).eq('email', me).select('full_name, must_change_password').maybeSingle()
      return json({ ok: true, full_name: data?.full_name ?? null, must_change_password: !!data?.must_change_password })
    }
    if (body?.op === 'password_changed') {
      await supabase.from('super_admins').update({ must_change_password: false }).eq('email', me)
      await log('team_password_changed', me)
      return json({ ok: true })
    }
    if (body?.op === 'list') {
      const { data, error } = await supabase.from('super_admins').select('id, email, full_name, is_active, added_by, created_at, last_seen_at, must_change_password').order('created_at')
      if (error) return json({ ok: false, error: 'The team list could not be read.' }, 500)
      return json({ ok: true, team: data ?? [], me })
    }
    if (body?.op === 'add') {
      const newEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (!EMAIL.test(newEmail) || newEmail.length > 254) throw new Bad('Check the email address.')
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      if (!fullName || fullName.length > 120 || /[\u0000-\u001f]/.test(fullName)) throw new Bad('Type the person\'s name.')
      const { data: existing } = await supabase.from('super_admins').select('id, is_active').eq('email', newEmail).maybeSingle()
      if (existing) throw new Bad(existing.is_active ? 'This person is already on the team.' : 'This person is on the team but switched off. Switch them on instead.')
      // The list row first: the database refuses any sign-in whose email is not on the list (migration 20261201200000).
      const { data: row, error } = await supabase.from('super_admins').insert({ email: newEmail, full_name: fullName, added_by: me, must_change_password: true })
        .select('id, email, full_name, is_active, added_by, created_at, last_seen_at, must_change_password').single()
      if (error) throw new Error('allowlist insert failed')
      const password = tempPassword()
      try {
        const user = await findUser(supabase, newEmail)
        if (user) {
          const { error: e } = await supabase.auth.admin.updateUserById(user.id, { password, email_confirm: true, ban_duration: 'none' })
          if (e) throw e
        } else {
          const { error: e } = await supabase.auth.admin.createUser({ email: newEmail, password, email_confirm: true, user_metadata: { full_name: fullName } })
          if (e) throw e
        }
      } catch {
        await supabase.from('super_admins').delete().eq('id', row.id)
        throw new Error('auth create failed')
      }
      await log('team_add', newEmail, { full_name: fullName })
      return json({ ok: true, member: row, password })
    }
    if (body?.op === 'set_active' || body?.op === 'reset') {
      if (typeof body.id !== 'string' || !UUID.test(body.id)) throw new Bad('Unknown person.')
      const { data: row } = await supabase.from('super_admins').select('id, email, is_active').eq('id', body.id).maybeSingle()
      if (!row) throw new Bad('Unknown person.')
      if (row.email === me) throw new Bad(body.op === 'reset' ? 'Change your own password from the menu at the top right.' : 'You cannot switch yourself off.')
      if (body.op === 'set_active') {
        const active = body.active === true
        const { error } = await supabase.from('super_admins').update({ is_active: active }).eq('id', row.id)
        if (error) throw new Bad(error.message?.includes('must stay') ? 'At least one super admin must stay switched on.' : 'Nothing was changed. Try again.')
        const user = await findUser(supabase, row.email)
        // A switched-off person is also signed out everywhere: their sign-in is banned until they are switched on again.
        if (user) await supabase.auth.admin.updateUserById(user.id, { ban_duration: active ? 'none' : '876000h' })
        await log(active ? 'team_switch_on' : 'team_switch_off', row.email)
        return json({ ok: true })
      }
      const password = tempPassword()
      const user = await findUser(supabase, row.email)
      if (!user) throw new Bad('This person has no sign-in yet. Switch them off and add them again.')
      const { error } = await supabase.auth.admin.updateUserById(user.id, { password })
      if (error) throw new Error('auth update failed')
      await supabase.from('super_admins').update({ must_change_password: true }).eq('id', row.id)
      await log('team_password_reset', row.email)
      return json({ ok: true, password })
    }
    return json({ ok: false, error: 'Unknown request' }, 400)
  } catch (e) {
    if (e instanceof Bad) return json({ ok: false, error: e.message }, 400)
    console.error(JSON.stringify({ event: 'admin_team_failed', message: e instanceof Error ? e.message : 'unknown' }))
    return json({ ok: false, error: 'Something went wrong. Nothing was changed.' }, 500)
  }
})
