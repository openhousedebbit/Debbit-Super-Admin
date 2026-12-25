import { ReactNode } from 'react'
import { CircleAlert, Info } from 'lucide-react'

/** One line the reader should see before the page: something to know, or something that failed. */
export default function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'bad'; children: ReactNode }) {
  const Icon = tone === 'bad' ? CircleAlert : Info
  return <div className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : undefined}><Icon size={17} aria-hidden /><div>{children}</div></div>
}
