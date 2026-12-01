import { FormEvent, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import DebbitLogo from '../../components/atoms/DebbitLogo'
import { loginStyles } from './Login.styles'
import { callTeam } from '../../lib/pro'

// Shown after signing in with a one-time password from the Team page, or from the "Change password" menu item.
export default function ChangePassword({ firstTime, onDone }: { firstTime: boolean; onDone: () => void }) {
  const { session, setNewPassword, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [again, setAgain]       = useState('')
  const [error, setError]       = useState<string | null>(null)
  const [loading, setLoading]   = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    if (password.length < 10) { setError('Use at least 10 characters.'); return }
    if (password !== again) { setError('The two passwords are not the same.'); return }
    setLoading(true)
    try {
      await setNewPassword(password)
      await callTeam({ op: 'password_changed' })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the new password.')
    } finally { setLoading(false) }
  }

  return (
    <div style={loginStyles.page}>
      <div style={loginStyles.card} className="fade-in">
        <div style={{ marginBottom: '28px' }}><DebbitLogo size="lg" badgeText="SUPER ADMIN PORTAL" showBadge={true} /></div>
        <h1 style={loginStyles.heading}>{firstTime ? 'Choose your own password' : 'Change your password'}</h1>
        <form onSubmit={(e) => { void submit(e) }} style={{ width: '100%' }}>
          <p style={loginStyles.subheading}>{firstTime ? 'You signed in with a one-time password. ' : ''}For {session?.user.email}</p>
          {error && <div className="alert alert-error">{error}</div>}
          <div style={loginStyles.formGroup}>
            <label style={loginStyles.label} htmlFor="cp-new">New password</label>
            <input id="cp-new" style={loginStyles.input} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>
          <div style={loginStyles.formGroup}>
            <label style={loginStyles.label} htmlFor="cp-again">Type it again</label>
            <input id="cp-again" style={loginStyles.input} type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary" style={loginStyles.submitBtn} disabled={loading}>{loading ? 'Saving…' : 'Save password'}</button>
          {firstTime
            ? <button type="button" className="btn btn-ghost" style={{ ...loginStyles.submitBtn, marginTop: 8 }} onClick={() => void signOut()}>Sign out</button>
            : <button type="button" className="btn btn-ghost" style={{ ...loginStyles.submitBtn, marginTop: 8 }} onClick={onDone}>Cancel</button>}
        </form>
      </div>
    </div>
  )
}
