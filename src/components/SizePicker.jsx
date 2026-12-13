// Choix de taille. `sizes` : liste de textes, ou d'objets { size, stock } (tailles épuisées barrées)
export default function SizePicker({ sizes, value, onChange }) {
  const list = sizes.map((s) => (typeof s === 'string' ? { size: s, stock: 1 } : s))
  return (
    <div className="sz">
      {list.map(({ size, stock }) => (
        <button type="button" key={size ?? 'unique'} className={(size === value ? 'on' : '') + (stock < 1 ? ' out' : '')}
          disabled={stock < 1} title={stock < 1 ? 'Épuisé' : stock <= 2 ? `Plus que ${stock}` : ''} onClick={() => onChange(size)}>
          {size ?? 'Unique'}
        </button>
      ))}
    </div>
  )
}

// Choix de couleur (pastilles)
export function ColorPicker({ colors, value, onChange }) {
  if (!colors.length) return null
  return (
    <div className="colors">
      {colors.map((c) => (
        <button type="button" key={c.name} className={'swatch' + (c.name === value ? ' on' : '') + (c.stock < 1 ? ' out' : '')}
          style={{ '--c': c.hex }} onClick={() => onChange(c.name)} aria-label={c.name} title={c.stock < 1 ? `${c.name} · épuisé` : c.name} />
      ))}
    </div>
  )
}

// taille par défaut : celle du milieu
export const midSize = (sizes) => sizes?.[Math.floor((sizes.length - 1) / 2)] ?? null
