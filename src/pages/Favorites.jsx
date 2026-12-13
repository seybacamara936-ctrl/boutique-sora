import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import ProductCard from '../components/ProductCard'
import { PRODUCT_SELECT } from '../lib/variants'

export default function Favorites() {
  const { favs } = useShop()
  const [products, setProducts] = useState(null)

  useEffect(() => {
    supabase.from('favorites').select(`created_at, product:products(${PRODUCT_SELECT})`).order('created_at', { ascending: false })
      .then(({ data }) => setProducts((data || []).map((f) => f.product).filter(Boolean)))
  }, [])

  // on cache tout de suite un article retiré des favoris
  const list = (products || []).filter((p) => favs.has(p.id))

  return (
    <main className="page">
      <div className="page-head">
        <h1>Mes favoris</h1>
        <p className="mute">{products ? `${list.length} article${list.length > 1 ? 's' : ''}` : 'Chargement…'}</p>
      </div>
      {products && !list.length && (
        <div className="empty">Pas encore de favoris. Touche le ♥ d’un article dans la <Link to="/boutique">boutique</Link>.</div>
      )}
      <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </main>
  )
}
