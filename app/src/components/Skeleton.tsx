// Quasar · designed and built by Haze
/* Placeholders in the shape of what is coming - a title, a row of figures, a list - so a
   page does not jump when its data lands. Screen readers hear "Loading" once. */
export function PageSkeleton() {
  return (
    <div className="page skel" role="status" aria-label="Loading">
      <div className="sk sk-title" />
      <div className="sk sk-line" style={{ width: '38%' }} />
      <div className="sk-cards">{[0, 1, 2].map(i => <div key={i} className="sk sk-card" />)}</div>
      <ListSkeleton rows={5} />
    </div>
  )
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="sk-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sk-row">
          <div className="sk sk-dot" />
          <div className="sk-col"><div className="sk sk-line" style={{ width: `${46 - i * 4}%` }} /><div className="sk sk-line sm" style={{ width: `${28 + i * 3}%` }} /></div>
        </div>
      ))}
    </div>
  )
}
