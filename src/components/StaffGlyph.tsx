import styles from './DanceScheduleGrid.module.css'

// The square (caller) / circle (cuer) before a name on a card whose session has
// both — see danceScheduleCardContent.tsx's hasCallerAndCuer. Drawn as SVG, not
// the □/○ characters it started as: at this small size many fonts round □'s
// corners until it's hard to tell from ○, and a font can't be made to do
// otherwise. Open outlines, not solid, so they don't read as list bullets. Its
// accessible name says what it marks, so a screen reader hears "Caller Ted
// Lizotte" rather than an unexplained symbol.
export function StaffGlyph({ role }: { role: 'caller' | 'cuer' }) {
  const isCaller = role === 'caller'
  return (
    <svg
      className={styles.staffGlyph}
      viewBox="0 0 10 10"
      role="img"
      aria-label={isCaller ? 'Caller' : 'Cuer'}
      data-shape={isCaller ? 'square' : 'circle'}
    >
      {isCaller ? (
        <rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" strokeWidth="1.3" />
      ) : (
        <circle cx="5" cy="5" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      )}
    </svg>
  )
}
