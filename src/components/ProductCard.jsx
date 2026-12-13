import { useState } from 'react'
import { fcfa, img } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import SizePicker, { midSize } from './SizePicker'

export default function ProductCard({ p }) {
  const { addToCart, favs, toggleFav } = useShop()
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState(midSize(p.sizes))
  const out = p.stock < 1
  return (
    <article className="card">
      <div className="card-img" style={{ backgroundImage: `url(${img(p.image_url)})` }}>
        <button className={'heart' + (favs.has(p.id) ? ' on' : '')} onClick={() => toggleFav(p.id)} aria-label="Ajouter aux favoris">♥</button>
        {out ? <span className="badge">Épuisé</span> : p.stock <= 5 && <span className="badge warn">Plus que {p.stock}</span>}
      </div>
      <div className="card-body">
        <small>{p.category}</small>
        <h4>{p.name}</h4>
        <div className="card-row">
          <strong>{fcfa(p.price)}</strong>
          <button className="plus" onClick={() => setOpen(!open)} disabled={out} aria-label="Choisir la taille">{open ? '−' : '+'}</button>
        </div>
        {open && (
          <div className="card-sizes">
            <SizePicker sizes={p.sizes} value={size} onChange={setSize} />
            <button className="btn" onClick={() => { addToCart(p, size); setOpen(false) }}>Ajouter au sac</button>
          </div>
        )}
      </div>
    </article>
  )
}
