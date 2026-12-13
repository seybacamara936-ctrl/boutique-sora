// Affiche une note de 0 à 5 ; si onPick est fourni, les étoiles sont cliquables
export default function Stars({ value = 0, count, onPick, size = 14 }) {
  return (
    <span className={'stars' + (onPick ? ' pick' : '')} style={{ fontSize: size }} aria-label={`${value.toFixed?.(1) ?? value} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) =>
        onPick ? (
          <button type="button" key={i} className={i <= value ? 'on' : ''} onClick={() => onPick(i)} aria-label={`${i} étoile${i > 1 ? 's' : ''}`}>★</button>
        ) : (
          <i key={i} className={i <= Math.round(value) ? 'on' : ''}>★</i>
        ))}
      {count !== undefined && <small> ({count})</small>}
    </span>
  )
}

export const avg = (reviews) =>
  reviews?.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0
