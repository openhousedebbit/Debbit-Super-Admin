import { ReactNode } from 'react'
import StatusBadge, { BadgeVariant } from '../atoms/StatusBadge'

interface StatCardProps {
  title: string
  value: string | number
  subtext?: string
  trend?: {
    value: string
    isUp?: boolean
  }
  badgeVariant?: BadgeVariant
  accentColor?: 'violet' | 'green' | 'red' | 'blue'
  icon?: ReactNode
}

export default function StatCard({ title, value, subtext, trend, badgeVariant = 'green', accentColor = 'violet', icon }: StatCardProps) {
  return (
    <div className={`card stat stat-${accentColor}`}>
      <div className="stat-head">
        {icon && <span className="stat-icon" aria-hidden="true">{icon}</span>}
        <span className="stat-title">{title}</span>
      </div>
      {value === '…' ? <div className="stat-value"><span className="skeleton" style={{ width: 72, height: 26 }} /></div> : <div className="stat-value">{value}</div>}
      {(trend || subtext) && (
        <div className="stat-foot">
          {trend && <StatusBadge variant={badgeVariant}>{trend.isUp ? '▲' : '▼'} {trend.value}</StatusBadge>}
          {subtext && <span>{subtext}</span>}
        </div>
      )}
    </div>
  )
}
