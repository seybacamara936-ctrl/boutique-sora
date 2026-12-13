import { useEffect, useState } from 'react'
import { supabase, fcfa, img, errMsg } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import { useAuth } from '../context/AuthContext'
import { CONFIG, PAYMENTS } from '../lib/config'

export const waOrderLink = (order, lines, c) => {
  const msg =
    `Bonjour ${CONFIG.brand} 👋 Voici ma commande n°${order.id} :\n\n` +
    lines.map((x) => `• ${x.name} — taille ${x.size} — x${x.qty} — ${fcfa(x.price * x.qty)}`).join('\n') +
    `\n\nTotal : ${fcfa(order.total)}\n\nNom : ${c.name}\nTéléphone : ${c.phone}\nLivraison : ${c.address}\nPaiement : ${c.payment}`
  return `https://wa.me/${CONFIG.whatsapp}?text=` + encodeURIComponent(msg)
}

export default function CartDrawer() {
  const { cart, total, setQty, clearCart, cartOpen, setCartOpen } = useShop()
  const { profile } = useAuth()
  const [c, setC] = useState({ name: '', phone: '', address: '', payment: PAYMENTS[0] })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null) // { order, lines, c }

  useEffect(() => {
    if (profile) setC((v) => ({
      ...v,
      name: v.name || profile.full_name || '',
      phone: v.phone || profile.phone || '',
      address: v.address || profile.address || '',
    }))
  }, [profile])

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && setCartOpen(false)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [setCartOpen])

  const set = (k) => (e) => setC({ ...c, [k]: e.target.value })
  const ok = c.name.trim() && c.phone.trim() && c.address.trim() && cart.length

  const order = async (e) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('place_order', {
      p_items: cart.map((x) => ({ product_id: x.product_id, size: x.size, qty: x.qty })),
      p_name: c.name, p_phone: c.phone, p_address: c.address, p_payment: c.payment,
    })
    setBusy(false)
    if (error) return setErr(errMsg(error))
    setDone({ order: data, lines: cart, c: { ...c } })
    clearCart()
  }

  const close = () => { setCartOpen(false); setTimeout(() => setDone(null), 300) }

  return (
    <div className={'veil' + (cartOpen ? ' on' : '')} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="drawer" role="dialog" aria-label="Ton sac">
        <div className="mh">
          <h3>{done ? 'Commande enregistrée' : 'Ton sac'}</h3>
          <button className="close" onClick={close} aria-label="Fermer">✕</button>
        </div>

        {done ? (
          <div className="done">
            <div className="okmark">✓</div>
            <p>Ta commande <b>n°{done.order.id}</b> de <b>{fcfa(done.order.total)}</b> est enregistrée.</p>
            <p className="mute">Dernière étape : envoie-la sur WhatsApp pour que la boutique la confirme et organise la livraison.</p>
            <a className="btn wa" href={waOrderLink(done.order, done.lines, done.c)} target="_blank" rel="noopener noreferrer">Envoyer sur WhatsApp →</a>
            <p className="tiny">Tu peux suivre son statut dans « Mon compte ».</p>
          </div>
        ) : !cart.length ? (
          <div className="empty">Ton sac est vide pour l’instant.</div>
        ) : (
          <>
            <div className="lines">
              {cart.map((x, i) => (
                <div className="bl" key={x.product_id + x.size}>
                  <div className="thumb" style={{ backgroundImage: `url(${img(x.image_url)})` }} />
                  <div>
                    {x.name}
                    <small>Taille {x.size} · {fcfa(x.price)}</small>
                    <div className="qty">
                      <button onClick={() => setQty(i, x.qty - 1)} aria-label="Moins">−</button>
                      <span>{x.qty}</span>
                      <button onClick={() => setQty(i, x.qty + 1)} aria-label="Plus">+</button>
                    </div>
                  </div>
                  <button className="rm" onClick={() => setQty(i, 0)} aria-label="Retirer">✕</button>
                </div>
              ))}
            </div>
            <div className="sub">Total <b>{fcfa(total)}</b><small>Frais de livraison confirmés sur WhatsApp</small></div>
            <form className="form" onSubmit={order}>
              <label>Nom complet<input value={c.name} onChange={set('name')} autoComplete="name" required /></label>
              <label>Téléphone<input value={c.phone} onChange={set('phone')} type="tel" placeholder="+223 …" autoComplete="tel" required /></label>
              <label>Quartier ou adresse<input value={c.address} onChange={set('address')} placeholder="ex. Hamdallaye ACI 2000" autoComplete="street-address" required /></label>
              <label>Paiement
                <select value={c.payment} onChange={set('payment')}>{PAYMENTS.map((p) => <option key={p}>{p}</option>)}</select>
              </label>
              {err && <div className="alert err">{err}</div>}
              <button className="btn" disabled={!ok || busy}>{busy ? 'Enregistrement…' : `Commander · ${fcfa(total)}`}</button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
