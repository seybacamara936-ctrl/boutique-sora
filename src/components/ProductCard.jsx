import { useState } from 'react'
import { Link } from 'react-router-dom'
import Stars, { avg } from './Stars'
import { fcfa, img } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import SizePicker, { ColorPicker } from './SizePicker'
import { colorsOf, sizesFor, defaultColor, defaultSize, mainImage } from '../lib/variants'

export default function ProductCard({ p }) {
  const { addToCart, favs, toggleFav } = useShop()
  const colors = colorsOf(p)
  const [open, setOpen] = useState(false)
  const [color, setColor] = useState(() => defaultColor(p))
  const [size, setSize] = useState(() => defaultSize(p, defaultColor(p)))
  const out = p.stock < 1
  const pickColor = (c) => { setColor(c); setSize(defaultSize(p, c)) }

  return (
    <article className="card">
      <div className="card-img" style={{ backgroundImage: `url(${img(mainImage(p, color))})` }}>
        <Link to={`/produit/${p.id}`} className="card-link" aria-label={p.name} />
        <button className={'heart' + (favs.has(p.id) ? ' on' : '')} onClick={() => toggleFav(p.id)} aria-pressed={favs.has(p.id)} aria-label={favs.has(p.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'} title={favs.has(p.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}>♥</button>
        {out ? <span className="badge">Épuisé</span> : p.stock <= 5 && <span className="badge warn">Plus que {p.stock}</span>}
      </div>
      <div className="card-body">
        <small>{p.category}</small>
        <h4><Link to={`/produit/${p.id}`}>{p.name}</Link></h4>
        {p.reviews?.length > 0 && <Stars value={avg(p.reviews)} count={p.reviews.length} size={12} />}
        {colors.length > 1 && (
          <div className="card-colors">{colors.map((c) => <i key={c.name} style={{ background: c.hex }} title={c.name} className={c.name === color ? 'on' : ''} />)}</div>
        )}
        <div className="card-row">
          <strong>{fcfa(p.price)}</strong>
          <button className="plus" onClick={() => setOpen(!open)} disabled={out} aria-label="Choisir la taille">{open ? '−' : '+'}</button>
        </div>
        {open && (
          <div className="card-sizes">
            <ColorPicker colors={colors} value={color} onChange={pickColor} />
            <SizePicker sizes={sizesFor(p, color)} value={size} onChange={setSize} />
            <button className="btn" onClick={() => { addToCart(p, size, 1, false, color); setOpen(false) }}>Ajouter au sac</button>
          </div>
        )}
      </div>
    </article>
  )
}
