import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, fcfa } from '../lib/supabase'
import { CATEGORIES } from '../lib/config'
import ProductCard from '../components/ProductCard'
import { avg } from '../components/Stars'
import { PRODUCT_SELECT } from '../lib/variants'

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

export default function Shop() {
  const [products, setProducts] = useState(null)
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false) // filtres sur mobile
  const q = params.get('q') || ''
  const cat = params.get('cat') || 'Tout'
  const sort = params.get('tri') || 'new'
  const min = params.get('min') || ''
  const max = params.get('max') || ''
  const stock = params.get('stock') === '1'
  const sizesKey = params.get('tailles') || ''
  const sizes = useMemo(() => sizesKey.split(',').filter(Boolean), [sizesKey])

  // les filtres sont dans l'adresse : on peut partager une recherche
  const set = (k, v) => {
    const p = new URLSearchParams(params)
    if (v === '' || v === null || v === false || (Array.isArray(v) && !v.length) || (k === 'cat' && v === 'Tout')) p.delete(k)
    else p.set(k, Array.isArray(v) ? v.join(',') : v === true ? '1' : v)
    setParams(p, { replace: true })
  }
  const setRange = (a, b) => {
    const p = new URLSearchParams(params)
    a ? p.set('min', a) : p.delete('min'); b ? p.set('max', b) : p.delete('max')
    setParams(p, { replace: true })
  }

  useEffect(() => {
    supabase.from('products').select(PRODUCT_SELECT).eq('active', true).order('created_at', { ascending: false })
      .then(({ data }) => setProducts(data || []))
  }, [])

  const bounds = useMemo(() => {
    const ps = (products || []).map((p) => p.price)
    return { lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0 }
  }, [products])

  const allSizes = useMemo(() => {
    const s = new Set()
    ;(products || []).filter((p) => cat === 'Tout' || p.category === cat).forEach((p) => p.sizes.forEach((x) => s.add(x)))
    return [...s].sort((a, b) => (isNaN(a) || isNaN(b) ? ORDER.indexOf(a) - ORDER.indexOf(b) : a - b))
  }, [products, cat])

  const list = useMemo(() => {
    if (!products) return []
    const s = norm(q.trim())
    let r = products.filter((p) =>
      (cat === 'Tout' || p.category === cat) &&
      (!s || norm(`${p.name} ${p.category} ${p.description || ''}`).includes(s)) &&
      (!min || p.price >= +min) && (!max || p.price <= +max) &&
      (!stock || p.stock > 0) &&
      (!sizes.length || sizes.some((z) => p.sizes.includes(z))))
    if (sort === 'asc') r = [...r].sort((a, b) => a.price - b.price)
    if (sort === 'desc') r = [...r].sort((a, b) => b.price - a.price)
    if (sort === 'note') r = [...r].sort((a, b) => avg(b.reviews) - avg(a.reviews) || b.reviews.length - a.reviews.length)
    return r
  }, [products, q, cat, sort, min, max, stock, sizes])

  const cats = ['Tout', ...CATEGORIES.filter((c) => products?.some((p) => p.category === c))]
  const active = [min || max, stock, sizes.length].filter(Boolean).length
  const ranges = [[0, 15000], [15000, 20000], [20000, 0]]

  return (
    <main className="page">
      <div className="page-head">
        <h1>Boutique</h1>
        <p className="mute">{products ? `${list.length} article${list.length > 1 ? 's' : ''}` : 'Chargement…'}</p>
      </div>
      <div className="filters">
        <input className="search" type="search" placeholder="Rechercher : jean, hoodie, baskets…" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Rechercher" />
        <select value={sort} onChange={(e) => set('tri', e.target.value === 'new' ? '' : e.target.value)} aria-label="Trier">
          <option value="new">Nouveautés</option>
          <option value="asc">Prix croissant</option>
          <option value="desc">Prix décroissant</option>
          <option value="note">Mieux notés</option>
        </select>
        <button className="btn ghost ftoggle" onClick={() => setOpen(!open)}>Filtres{active ? ` (${active})` : ''}</button>
      </div>
      <div className="chips">
        {cats.map((c) => <button key={c} className={'chip' + (c === cat ? ' on' : '')} onClick={() => set('cat', c)}>{c}</button>)}
      </div>

      <div className="shop">
        <aside className={'fpanel' + (open ? ' open' : '')}>
          <div className="fblock">
            <b>Prix (FCFA)</b>
            <div className="two">
              <input type="number" min="0" step="500" placeholder="Min" value={min} onChange={(e) => set('min', e.target.value)} aria-label="Prix minimum" />
              <input type="number" min="0" step="500" placeholder="Max" value={max} onChange={(e) => set('max', e.target.value)} aria-label="Prix maximum" />
            </div>
            <div className="chips">
              {ranges.map(([a, b]) => {
                const on = min === (a ? String(a) : '') && max === (b ? String(b) : '')
                return (
                  <button key={a + '-' + b} className={'chip' + (on ? ' on' : '')} onClick={() => (on ? setRange(0, 0) : setRange(a, b))}>
                    {!a ? `Moins de ${fcfa(b)}` : !b ? `Plus de ${fcfa(a)}` : `${fcfa(a)} à ${fcfa(b)}`}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="fblock">
            <label className="check"><input type="checkbox" checked={stock} onChange={(e) => set('stock', e.target.checked)} /> Disponible seulement</label>
          </div>
          {allSizes.length > 0 && (
            <div className="fblock">
              <b>Tailles</b>
              <div className="sz">
                {allSizes.map((z) => (
                  <button key={z} className={sizes.includes(z) ? 'on' : ''} onClick={() => set('tailles', sizes.includes(z) ? sizes.filter((x) => x !== z) : [...sizes, z])}>{z}</button>
                ))}
              </div>
            </div>
          )}
          {(active > 0 || q || cat !== 'Tout') && <button className="link" onClick={() => setParams({}, { replace: true })}>Effacer tous les filtres</button>}
        </aside>

        <div>
          {products && !list.length && <div className="empty">Aucun article ne correspond. Essaie d’enlever un filtre.</div>}
          <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        </div>
      </div>
    </main>
  )
}
