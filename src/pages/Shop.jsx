import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CATEGORIES } from '../lib/config'
import ProductCard from '../components/ProductCard'

export default function Shop() {
  const [products, setProducts] = useState(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('Tout')
  const [sort, setSort] = useState('new')

  useEffect(() => {
    supabase.from('products').select('*, reviews(rating)').eq('active', true).order('created_at', { ascending: false })
      .then(({ data }) => setProducts(data || []))
  }, [])

  const list = useMemo(() => {
    if (!products) return []
    const s = q.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    let r = products.filter((p) =>
      (cat === 'Tout' || p.category === cat) &&
      (!s || (p.name + ' ' + p.category).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(s)))
    if (sort === 'asc') r = [...r].sort((a, b) => a.price - b.price)
    if (sort === 'desc') r = [...r].sort((a, b) => b.price - a.price)
    return r
  }, [products, q, cat, sort])

  const cats = ['Tout', ...CATEGORIES.filter((c) => products?.some((p) => p.category === c))]

  return (
    <main className="page">
      <div className="page-head">
        <h1>Boutique</h1>
        <p className="mute">{products ? `${list.length} article${list.length > 1 ? 's' : ''}` : 'Chargement…'}</p>
      </div>
      <div className="filters">
        <input className="search" type="search" placeholder="Rechercher : jean, hoodie, baskets…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
        <div className="chips">
          {cats.map((c) => <button key={c} className={'chip' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier">
          <option value="new">Nouveautés</option>
          <option value="asc">Prix croissant</option>
          <option value="desc">Prix décroissant</option>
        </select>
      </div>
      {products && !list.length && <div className="empty">Aucun article ne correspond à ta recherche.</div>}
      <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </main>
  )
}
