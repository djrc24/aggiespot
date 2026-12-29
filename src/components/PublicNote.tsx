/** The site is public, so drivers need to know not to rely on it for a real space. */
export function PublicNote({ className = '' }: { className?: string }) {
  return (
    <p className={className}>Student engineering project, not an official A&amp;T service. Open counts are sample data.</p>
  )
}
