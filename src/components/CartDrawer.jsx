import { variantLabel } from '../lib/variants'
import { useEffect, useState } from 'react'
import { supabase, fcfa, img, errMsg } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import { useAuth } from '../context/AuthContext'
import { CONFIG, PAYMENTS, ONLINE } from '../lib/config'

export const waOrderLink = (order, lines, c) => {
  const msg =
    `Bonjour ${CONFIG.brand} 👋 Voici ma commande n°${order.id} :\n\n` +
    lines.map((x) => `• ${x.name} — ${variantLabel(x.color, x.size)} — x${x.qty} — ${fcfa(x.price * x.qty)}`).join('\n') +
    (order.discount ? `\n\nCode promo ${c.promo} : -${fcfa(order.discount)}` : '') +
    `\nLivraison (${c.zoneName}) : ${order.delivery_fee ? fcfa(order.delivery_fee) : 'offerte'}` +
    `\nTotal : ${fcfa(order.total)}\n\nNom : ${c.name}\nTéléphone : ${c.phone}\nAdresse : ${c.address}\nPaiement : ${c.payment}`
  return `https://wa.me/${CONFIG.whatsapp}?text=` + encodeURIComponent(msg)
}

export default function CartDrawer() {
  const { cart, total, setQty, clearCart, cartOpen, setCartOpen } = useShop()
  const { profile } = useAuth()
  const [c, setC] = useState({ name: '', phone: '', address: '', payment: PAYMENTS[0], zone: '' })
  const [zones, setZones] = useState([])
  const [online, setOnline] = useState(false)
  const [promo, setPromo] = useState({ input: '', code: '', percent: 0, err: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)

  // zones et réglages : rechargés à chaque ouverture du sac
  useEffect(() => {
    if (!cartOpen) return
    supabase.from('delivery_zones').select('*').eq('active', true).order('position').then(({ data }) => setZones(data || []))
    supabase.from('shop_settings').select('online_payment').maybeSingle().then(({ data }) => setOnline(!!data?.online_payment))
  }, [cartOpen])

  useEffect(() => {
    if (profile) setC((v) => ({ ...v, name: v.name || profile.full_name || '', phone: v.phone || profile.phone || '', address: v.address || profile.address || '' }))
  }, [profile])

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && setCartOpen(false)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [setCartOpen])

  const set = (k) => (e) => setC({ ...c, [k]: e.target.value })
  const zone = zones.find((z) => String(z.id) === String(c.zone))
  const discount = Math.round((total * promo.percent) / 100)
  const grand = total - discount + (zone?.fee || 0)
  const payments = online ? [ONLINE, ...PAYMENTS] : PAYMENTS
  const ok = c.name.trim() && c.phone.trim() && c.address.trim() && zone && cart.length

  const applyPromo = async () => {
    const code = promo.input.trim().toUpperCase()
    if (!code) return
    const { data, error } = await supabase.rpc('check_promo', { p_code: code })
    if (error) return setPromo({ ...promo, code: '', percent: 0, err: errMsg(error) })
    setPromo({ input: code, code, percent: data, err: '' })
  }

  const order = async (e) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('place_order', {
      p_items: cart.map((x) => ({ product_id: x.product_id, variant_id: x.variant_id ?? null, size: x.size, qty: x.qty })),
      p_name: c.name, p_phone: c.phone, p_address: c.address, p_payment: c.payment,
      p_zone_id: zone.id, p_promo: promo.code || null,
    })
    if (error) { setBusy(false); return setErr(errMsg(error)) }
    const info = { order: data, lines: cart, c: { ...c, zoneName: zone.name, promo: promo.code } }
    clearCart(); setPromo({ input: '', code: '', percent: 0, err: '' })

    if (c.payment === ONLINE) {
      // Crée la facture PayDunya côté serveur puis envoie le client sur la page de paiement
      const { data: pay, error: payErr } = await supabase.functions.invoke('paydunya-create', { body: { order_id: data.id } })
      if (!payErr && pay?.url) { location.href = pay.url; return }
      setBusy(false)
      return setDone({ ...info, payError: true })
    }
    setBusy(false)
    setDone(info)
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
            {done.payError
              ? <div className="alert err">Le paiement en ligne n’a pas pu démarrer. Envoie ta commande sur WhatsApp : on t’enverra un lien de paiement Orange Money ou Moov.</div>
              : <p className="mute">Dernière étape : envoie-la sur WhatsApp pour que la boutique la confirme et organise la livraison.</p>}
            <a className="btn wa" href={waOrderLink(done.order, done.lines, done.c)} target="_blank" rel="noopener noreferrer">Envoyer sur WhatsApp →</a>
            <p className="tiny">Tu peux suivre son statut et télécharger ta facture dans « Mon compte ».</p>
          </div>
        ) : !cart.length ? (
          <div className="empty">Ton sac est vide pour l’instant.</div>
        ) : (
          <>
            <div className="lines">
              {cart.map((x, i) => (
                <div className="bl" key={x.product_id + "-" + (x.variant_id ?? x.size)}>
                  <div className="thumb" style={{ backgroundImage: `url(${img(x.image_url)})` }} />
                  <div>
                    {x.name}
                    <small>{variantLabel(x.color, x.size)} · {fcfa(x.price)}</small>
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

            <div className="promo">
              <input value={promo.input} onChange={(e) => setPromo({ ...promo, input: e.target.value.toUpperCase(), err: '' })} placeholder="Code promo" aria-label="Code promo" />
              <button type="button" className="btn ghost" onClick={applyPromo}>Appliquer</button>
            </div>
            {promo.err && <div className="alert err">{promo.err}</div>}
            {promo.code && <div className="alert ok">Code {promo.code} appliqué : -{promo.percent} %</div>}

            <form className="form" onSubmit={order}>
              <label>Zone de livraison
                <select value={c.zone} onChange={set('zone')} required>
                  <option value="">Choisis ton quartier…</option>
                  {zones.map((z) => <option key={z.id} value={z.id}>{z.name} — {z.fee ? fcfa(z.fee) : 'gratuit'}</option>)}
                </select>
              </label>
              <label>Adresse précise<input value={c.address} onChange={set('address')} placeholder="Rue, porte, repère…" autoComplete="street-address" required /></label>
              <div className="two">
                <label>Nom complet<input value={c.name} onChange={set('name')} autoComplete="name" required /></label>
                <label>Téléphone<input value={c.phone} onChange={set('phone')} type="tel" placeholder="+223 …" autoComplete="tel" required /></label>
              </div>
              <label>Paiement
                <select value={c.payment} onChange={set('payment')}>{payments.map((p) => <option key={p}>{p}</option>)}</select>
              </label>

              <div className="sums">
                <div><span>Sous-total</span><span>{fcfa(total)}</span></div>
                {promo.code && <div className="green"><span>Code {promo.code}</span><span>-{fcfa(discount)}</span></div>}
                <div><span>Livraison</span><span>{zone ? (zone.fee ? fcfa(zone.fee) : 'Gratuite') : '—'}</span></div>
                <div className="grand"><span>Total</span><span>{fcfa(grand)}</span></div>
              </div>
              {err && <div className="alert err">{err}</div>}
              <button className="btn" disabled={!ok || busy}>
                {busy ? 'Enregistrement…' : c.payment === ONLINE ? `Payer ${fcfa(grand)}` : `Commander · ${fcfa(grand)}`}
              </button>
              {!zone && <p className="tiny">Choisis ta zone de livraison pour commander.</p>}
            </form>
          </>
        )}
      </div>
    </div>
  )
}
