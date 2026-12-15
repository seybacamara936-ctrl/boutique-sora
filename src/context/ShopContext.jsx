import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { variantOf, mainImage } from '../lib/variants'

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
  const navigate = useNavigate()
  const loc = useLocation()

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

  // Visiteur sans compte : on l'envoie se connecter, puis il revient sur la même page
  const askLogin = useCallback((m) => {
    toast(m)
    navigate('/connexion', { state: { from: loc.pathname } })
  }, [toast, navigate, loc.pathname])

  // Ligne du panier : { product_id, variant_id, name, price, image_url, size, color, qty }
  const addToCart = useCallback((p, size, qty = 1, quiet = false, color = null) => {
    if (!user) return askLogin('Connecte-toi pour ajouter au sac')
    const v = variantOf(p, color, size)
    if (v && v.stock < 1) return toast('Cette taille est épuisée')
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === p.id && (v ? x.variant_id === v.id : x.size === size))
      const cap = v ? v.stock : 20
      if (i >= 0) return c.map((x, j) => (j === i ? { ...x, qty: Math.min(20, cap, x.qty + qty) } : x))
      return [...c, { product_id: p.id, variant_id: v?.id ?? null, name: p.name, price: p.price, image_url: mainImage(p, color), size, color, qty: Math.min(qty, cap) }]
    })
    if (!quiet) toast(`${p.name} ajouté${color || size ? ' · ' + [color, size && 'taille ' + size].filter(Boolean).join(' · ') : ''}`)
  }, [toast, user, askLogin])

  const setQty = (i, q) =>
    setCart((c) => (q < 1 ? c.filter((_, j) => j !== i) : c.map((x, j) => (j === i ? { ...x, qty: Math.min(20, q) } : x))))
  const clearCart = () => setCart([])

  const toggleFav = async (pid) => {
    if (!user) return askLogin('Connecte-toi pour garder tes favoris')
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
