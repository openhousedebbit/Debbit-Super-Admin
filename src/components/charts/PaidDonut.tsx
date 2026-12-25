import { PaidState } from '../../lib/pro'
import { Donut } from './charts'

// Paid or not across customers, in the same five states as paidState (its rank says which).
const STATES = [
  { rank: 4, name: 'Paid', color: 'var(--ring-good)' }, { rank: 2, name: 'Due within 7 days', color: 'var(--ring-warn)' },
  { rank: 0, name: 'Overdue or trial ended', color: 'var(--ring-bad)' }, { rank: 3, name: 'On trial', color: 'var(--ring-info)' }, { rank: 1, name: 'Not set', color: 'var(--ring-none)' },
]
export default function PaidDonut({ states }: { states: PaidState[] }) {
  return <Donut label="Paid or not" centre={states.length} centreLabel={states.length === 1 ? 'customer' : 'customers'}
    parts={STATES.map(x => ({ name: x.name, color: x.color, value: states.filter(p => p.rank === x.rank).length }))} />
}
