/** Initials of a business or person, in one quiet tone. */
export default function Avatar({ name }: { name: string }) {
  const words = name.split(/[\s@._-]+/).filter(Boolean)
  return <span className="avatar" aria-hidden="true">{((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase()}</span>
}
