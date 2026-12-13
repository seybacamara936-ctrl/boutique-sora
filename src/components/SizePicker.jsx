export default function SizePicker({ sizes, value, onChange }) {
  return (
    <div className="sz">
      {sizes.map((s) => (
        <button type="button" key={s} className={s === value ? 'on' : ''} onClick={() => onChange(s)}>{s}</button>
      ))}
    </div>
  )
}

// taille par défaut : celle du milieu
export const midSize = (sizes) => sizes?.[Math.floor((sizes.length - 1) / 2)] ?? null
