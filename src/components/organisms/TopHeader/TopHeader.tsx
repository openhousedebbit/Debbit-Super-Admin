import { useState, useRef, useEffect } from 'react'
import { KeyRound, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useTheme } from '../../../context/ThemeContext'
import Avatar from '../../atoms/Avatar'
import DebbitLogo from '../../atoms/DebbitLogo'

export default function TopHeader({ menuOpen, onMenu }: { menuOpen: boolean; onMenu: () => void }) {
  const { session, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const email = session?.user?.email ?? ''
  const name  = session?.user?.user_metadata?.full_name || email.split('@')[0]

  const handleLogout = async () => {
    await signOut()
    setShowDropdown(false)
  }

  useEffect(() => {
    if (!showDropdown) return
    const outside = (e: MouseEvent) => { if (!dropdownRef.current?.contains(e.target as Node)) setShowDropdown(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowDropdown(false) }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key) }
  }, [showDropdown])

  return (
    <header className="top-bar">
      <button type="button" className="icon-btn menu-btn" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="main-menu" onClick={onMenu}>
        {menuOpen ? <X size={19} /> : <Menu size={19} />}
      </button>
      <DebbitLogo size="sm" />
      <div style={{ flex: 1 }} />
      <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'} title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <div style={{ position: 'relative' }} ref={dropdownRef}>
        <button type="button" className="profile" aria-label={`Your account, ${name}`} aria-expanded={showDropdown} onClick={() => setShowDropdown(!showDropdown)}>
          <Avatar name={name} />
          <span><b>{name}</b><small>Super Admin</small></span>
        </button>
        {showDropdown && (
          <div className="profile-menu">
            <p>{email}</p>
            <a href="/password"><KeyRound size={16} aria-hidden />Change password</a>
            <button type="button" onClick={() => void handleLogout()}><LogOut size={16} aria-hidden />Sign out</button>
          </div>
        )}
      </div>
    </header>
  )
}
