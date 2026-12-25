import { ReactNode } from 'react'
import { CircleCheck, CircleDashed, CircleX, TriangleAlert } from 'lucide-react'

type State = 'ok' | 'bad' | 'warn' | 'none'
const ICON = { ok: CircleCheck, bad: CircleX, warn: TriangleAlert, none: CircleDashed }
const WORD: Record<State, string> = { ok: 'OK', bad: 'Problem', warn: 'Warning', none: 'Not checked' }

/** A status icon with its words beside it. Without words, the icon says its own state to screen readers. */
export default function Mark({ state, children }: { state: State; children?: ReactNode }) {
  const Icon = ICON[state]
  return <span className={`mark mark-${state}`}><Icon size={15} aria-hidden={children ? true : undefined} aria-label={children ? undefined : WORD[state]} />{children && <span>{children}</span>}</span>
}
