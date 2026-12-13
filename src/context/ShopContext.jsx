import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

const ShopCtx = createContext(null)
const KEY = 'sora-cart-v1'

export function ShopProvider({ children }) {
  const { user } = useAuth()
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
  })
  const [favs, setFavs] = useState(new Set())
  const [cartOpen, setCartOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const timer = useRef()

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(cart)) } catch { /* stockage indisponible */ }
  }, [cart])

  // Favoris : chargés depuis Supabase pour l'utilisateur connecté
  useEffect(() => {
    if (!user) return setFavs(new Set())
    supabase.from('favorites').select('product_id').then(({ data }) =>
      setFavs(new Set((data || []).map((f) => f.product_id))))
  }, [user])

  const toast = useCallback((m) => {
    setToastMsg(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToastMsg(''), 2200)
  }, [])

  // Ligne du panier : { product_id, name, price, image_url, size, qty }
  const addToCart = useCallback((p, size, qty = 1, quiet = false) => {
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === p.id && x.size === size)
      if (i >= 0) return c.map((x, j) => (j === i ? { ...x, qty: Math.min(20, x.qty + qty) } : x))
      return [...c, { product_id: p.id, name: p.name, price: p.price, image_url: p.image_url, size, qty }]
    })
    if (!quiet) toast(`${p.name} ajouté · taille ${size}`)
  }, [toast])

  const setQty = (i, q) =>
    setCart((c) => (q < 1 ? c.filter((_, j) => j !== i) : c.map((x, j) => (j === i ? { ...x, qty: Math.min(20, q) } : x))))
  const clearCart = () => setCart([])

  const toggleFav = async (pid) => {
    if (!user) return
    const on = favs.has(pid)
    const next = new Set(favs)
    on ? next.delete(pid) : next.add(pid)
    setFavs(next)
    const { error } = on
      ? await supabase.from('favorites').delete().eq('product_id', pid).eq('user_id', user.id)
      : await supabase.from('favorites').insert({ product_id: pid })
    if (error) { setFavs(favs); toast('Impossible de modifier les favoris') }
    else toast(on ? 'Retiré des favoris' : 'Ajouté aux favoris ♥')
  }

  const count = cart.reduce((a, x) => a + x.qty, 0)
  const total = cart.reduce((a, x) => a + x.qty * x.price, 0)

  return (
    <ShopCtx.Provider value={{ cart, count, total, addToCart, setQty, clearCart, favs, toggleFav, cartOpen, setCartOpen, toast }}>
      {children}
      <div className={'toast' + (toastMsg ? ' on' : '')} role="status">{toastMsg}</div>
    </ShopCtx.Provider>
  )
}

export const useShop = () => useContext(ShopCtx)
