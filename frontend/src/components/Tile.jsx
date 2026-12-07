// One summary box: a big number with a small label under it.
// highlight = teal background, for the most important number.

export default function Tile({ number, label, highlight }) {
  return (
    <div className={highlight ? 'tile highlight' : 'tile'}>
      <span className="tile-number">{number}</span>
      <span className="tile-label">{label}</span>
    </div>
  )
}
