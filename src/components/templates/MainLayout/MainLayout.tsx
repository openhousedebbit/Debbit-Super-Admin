import { ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import TopHeader from '../../organisms/TopHeader/TopHeader'
import Sidebar from '../../organisms/Sidebar/Sidebar'

export default function MainLayout({ children }: { children: ReactNode }) {
  // On a phone the menu is a drawer: the header button opens it; choosing a page, Escape or the dimmed page closes it.
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setMenu(false) }, [pathname])
  useEffect(() => {
    if (!menu) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [menu])
  return (
    <div className="app-shell">
      <TopHeader menuOpen={menu} onMenu={() => setMenu(m => !m)} />
      <div className="app-main">
        <Sidebar open={menu} />
        {menu && <button type="button" className="side-scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}
