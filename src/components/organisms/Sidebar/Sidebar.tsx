import { Fragment, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Activity, Building2, CreditCard, HeartPulse, House, LucideIcon, Plus, RefreshCw, ShieldCheck, Store, Users } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { oldOsConnected } from '../../molecules/OldOsNotice'

interface NavItem { to: string; label: string; about: string; icon: LucideIcon; group?: string; badge?: string }

const NAV: NavItem[] = [
  { to: '/',            label: 'Today',       about: 'Platform at a glance', icon: House },
  { to: '/businesses',  label: 'Businesses',  about: 'Tenant accounts',      icon: Building2 },
  { to: '/users',       label: 'Users',       about: 'Registered accounts',   icon: Users },
  { to: '/telemetry',   label: 'Telemetry',   about: 'Error and crash logs',  icon: Activity },
  { to: '/sync',        label: 'Sync health', about: 'Workstations and tills', icon: RefreshCw },
  { to: '/billing',     label: 'Billing',     about: 'Subscriptions',  icon: CreditCard },
  { to: '/pro',         label: 'Pro customers', about: 'debbit Pro', icon: Store },
]

// The menu for debbit Pro (the old debbit OS pages off): customers first, then usage and servers, then the team.
const PRO_NAV: NavItem[] = [
  { to: '/',            label: 'Today',          about: 'Every customer at a glance', icon: House },
  { to: '/pro',         label: 'Customers',      about: 'Every Pro business',        icon: Store, group: 'Customers' },
  { to: '/pro/new',     label: 'New business',   about: 'Add a customer and owner',  icon: Plus },
  { to: '/users',       label: 'People',         about: 'Who signs in to each shop', icon: Users },
  { to: '/billing',     label: 'Billing',        about: 'Paid or not',               icon: CreditCard },
  { to: '/telemetry',   label: 'Usage',          about: 'Activity and AI per customer', icon: Activity, group: 'Platform' },
  { to: '/sync',        label: 'Site health',    about: 'Disk, backups, errors',     icon: HeartPulse },
  { to: '/team',        label: 'Team',           about: 'Who can sign in here',      icon: ShieldCheck },
]

// A customer's own page (/pro/some-shop) keeps Customers lit; New business is its own page.
const isOpen = (to: string, path: string) => to === '/pro' ? path === '/pro' || (path.startsWith('/pro/') && path !== '/pro/new') : to === '/' ? path === '/' : path.startsWith(to)

export default function Sidebar({ open }: { open: boolean }) {
  const { pathname } = useLocation()
  const [businessCount, setBusinessCount] = useState<number | null>(null)
  const [userCount, setUserCount] = useState<number | null>(null)

  useEffect(() => {
    async function fetchCounts() {
      const [bizRes, userRes] = await Promise.all([
        supabase.from('businesses').select('id', { count: 'exact', head: true }),
        supabase.from('business_members').select('id', { count: 'exact', head: true }),
      ])
      if (!bizRes.error && bizRes.count !== null) setBusinessCount(bizRes.count)
      if (!userRes.error && userRes.count !== null) setUserCount(userRes.count)
    }
    if (oldOsConnected) void fetchCounts()
  }, [])

  const items = oldOsConnected ? [...NAV, PRO_NAV[PRO_NAV.length - 1]].map(item =>
    item.to === '/businesses' ? { ...item, badge: businessCount !== null ? `${businessCount} active` : '…' }
      : item.to === '/users' ? { ...item, badge: userCount !== null ? String(userCount) : '…' } : item) : PRO_NAV

  return (
    <nav id="main-menu" className={`side${open ? ' open' : ''}`} aria-label="Main menu">
      {items.map(({ to, label, about, icon: Icon, group, badge }) => (
        <Fragment key={to}>
          {group && <div className="side-group">{group}</div>}
          <Link to={to} title={about} className={`side-link${isOpen(to, pathname) ? ' active' : ''}`} aria-current={isOpen(to, pathname) ? 'page' : undefined}>
            <Icon size={18} aria-hidden />
            <span style={{ flex: 1 }}>{label}</span>
            {badge && <span className="badge badge-purple">{badge}</span>}
          </Link>
        </Fragment>
      ))}
    </nav>
  )
}
