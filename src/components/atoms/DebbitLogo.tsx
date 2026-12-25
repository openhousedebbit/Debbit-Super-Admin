import React from 'react'

interface DebbitLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showBadge?: boolean
  badgeText?: string
}

export default function DebbitLogo({
  size = 'md',
  showBadge = true,
  badgeText = 'Super Admin',
}: DebbitLogoProps) {
  const heights = { sm: '19px', md: '23px', lg: '28px' }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <img className="logo-light" src="/debbit-logo.png" alt="debbit" style={{ height: heights[size], width: 'auto', objectFit: 'contain' }} />
      <img className="logo-dark" src="/debbit-logo-white.png" alt="debbit" style={{ height: heights[size], width: 'auto', objectFit: 'contain' }} />

      {showBadge && (
        <div
          style={{
            fontSize: '12px',
            color: 'var(--purple-main)',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          {badgeText}
        </div>
      )}
    </div>
  )
}
