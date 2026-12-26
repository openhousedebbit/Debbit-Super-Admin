import { createClient, SupabaseClient } from '@supabase/supabase-js'

// Super Admin's own Supabase project (FINFLOW organisation, set up 1 Dec 2026). Not debbit Go's project.
// The anon key is PUBLIC by design (it ships in every page's JavaScript; row-level security is what
// protects the data), so a built-in copy is safe. It is only used when the configured value is
// missing or malformed — e.g. someone pasted the masked "eyJhbGci•••••" text from a dashboard into
// the host's environment variables, which silently breaks every request.
const BUILTIN_URL = 'https://cajsxfxpxppevfkxaxdt.supabase.co'
const BUILTIN_ANON_KEY = [
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  'eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNhanN4ZnhweHBwZXZma3hheGR0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI1NjUxNjksImV4cCI6MjA4ODE0MTE2OX0',
  'dEWj-XOg8NRAKfCLAFA1TgTrNzA5_EMTjkVzQsHlIcs',
].join('.')

const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.co$/

const configuredUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  import.meta.env.SUPABASE_URL ||
  ''
) as string

const configuredKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.SUPABASE_ANON_KEY ||
  ''
) as string

// debbit Go's project (pzhwkjrznchbjdsdofsp) is never Super Admin's: a host still configured with it gets the built-in project.
const GO_REF = 'pzhwkjrznchbjdsdofsp'
const useConfigured = URL_RE.test(configuredUrl.trim()) && JWT_RE.test(configuredKey.trim()) && !configuredUrl.includes(GO_REF) && !configuredKey.includes('InB6aHdranJ6bmNoYmpkc2RvZnNw')
export const envUrl = useConfigured ? configuredUrl.trim() : BUILTIN_URL
export const envAnonKey = useConfigured ? configuredKey.trim() : BUILTIN_ANON_KEY

// Kept for callers that show a "configuration missing" screen; with the built-in values this
// is now only true if someone deliberately blanks them in code.
export const isMissingConfig = !envUrl || !envAnonKey

// Read the reset-password link before the client starts: supabase-js signs in from the URL and then clears it, and it can
// announce PASSWORD_RECOVERY before the app has subscribed. type=recovery in the hash (or ?reset from our own link) means
// the person came to set a new password; an error in the hash means the link was expired or already used.
const startHash = typeof window !== 'undefined' ? new URLSearchParams(window.location.hash.replace(/^#/, '')) : new URLSearchParams()
const startQuery = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
export const openedFromResetLink = startHash.get('type') === 'recovery' || startQuery.has('reset') || startQuery.get('type') === 'recovery'
const linkErrorCode = startHash.get('error_code') || startQuery.get('error_code')
export const resetLinkError: string | null = linkErrorCode
  ? (startHash.get('error_description') || startQuery.get('error_description') || linkErrorCode).replace(/\+/g, ' ')
  : null

export const supabase: SupabaseClient = createClient(envUrl, envAnonKey)
