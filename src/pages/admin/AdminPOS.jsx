import { useMemo, useState } from 'react'
import { supabase, fcfa, img, errMsg } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'
import { downloadInvoice } from '../../lib/invoice'
import { METHODS } from './PaymentModal'
import { colorsOf, sizesFor, defaultColor, defaultSize, variantOf, mainImage } from '../../lib/variants'

// Caisse : ventes faites dans la boutique physique (stock et recettes mis à jour)
export default function AdminPOS({ products, onDone }) {
  const { toast } = useShop()
  const [q, setQ] = useState('')
  const [lines, setLines] = useState([]) // { p, size, qty }
  const [c, setC] = useState({ name: '', phone: '', discount: '', paid: '', method: METHODS[0], note: '' })
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return products.filter((p) => !s || p.name.toLowerCase().includes(s) || p.category.toLowerCase().includes(s))
  }, [q, products])

  const add = (p) => {
    if (p.stock < 1) return toast('Épuisé')
    const color = defaultColor(p)
    const size = defaultSize(p, color)
    setLines((l) => {
      const i = l.findIndex((x) => x.p.id === p.id && x.size === size && x.color === color)
      if (i >= 0) return l.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x))
      return [...l, { p, color, size, qty: 1 }]
    })
  }
  const upd = (i, v) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...v } : x)).filter((x) => x.qty > 0))

  const sub = lines.reduce((a, x) => a + x.p.price * x.qty, 0)
  const disc = Math.min(+c.discount || 0, sub)
  const total = sub - disc
  const paid = c.paid === '' ? total : Math.min(+c.paid || 0, total)
  const reste = total - paid
  const set = (k) => (e) => setC({ ...c, [k]: e.target.value })

  const validate = async () => {
    if (!lines.length) return
    if (reste > 0 && (!c.name.trim() || !c.phone.trim())) return toast('Vente à crédit : nom et téléphone obligatoires')
    setBusy(true)
    const { data, error } = await supabase.rpc('pos_sale', {
      p_items: lines.map((x) => ({ product_id: x.p.id, variant_id: variantOf(x.p, x.color, x.size)?.id ?? null, size: x.size, qty: x.qty })),
      p_customer: c.name, p_phone: c.phone, p_discount: disc, p_paid: paid, p_method: c.method, p_note: c.note,
    })
    setBusy(false)
    if (error) return toast(errMsg(error))
    const order = {
      id: data.id, created_at: new Date().toISOString(), customer_name: c.name || 'Client comptoir', phone: c.phone || '-',
      address: 'Vente en boutique', delivery_zone: 'Boutique', payment: c.method, paid: data.reste === 0, status: 'livree',
      subtotal: sub, discount: disc, promo_code: disc ? 'remise' : null, delivery_fee: 0, total: data.total,
      order_items: lines.map((x, i) => ({ id: i, name: x.p.name, color: x.color, size: x.size, qty: x.qty, unit_price: x.p.price })),
    }
    setReceipt({ ...data, order })
    setLines([]); setC({ name: '', phone: '', discount: '', paid: '', method: METHODS[0], note: '' })
    onDone()
  }

  return (
    <div className="pos">
      <section className="pos-list">
        <input className="search" type="search" placeholder="Chercher un article…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Chercher un article" />
        <div className="pos-grid">
          {list.map((p) => (
            <button key={p.id} className={'pos-item' + (p.stock < 1 ? ' off' : '')} onClick={() => add(p)}>
              <span className="thumb" style={{ backgroundImage: `url(${img(mainImage(p, defaultColor(p)))})` }} />
              <b>{p.name}</b>
              <small>{fcfa(p.price)} · {p.stock} en stock</small>
            </button>
          ))}
        </div>
      </section>

      <section className="box pos-cart">
        <h3>Vente en boutique</h3>
        {!lines.length && <p className="mute small">Touche un article à gauche pour l’ajouter.</p>}
        {lines.map((x, i) => (
          <div className="pos-line" key={x.p.id + '|' + x.color + '|' + x.size}>
            <div><b>{x.p.name}</b><small>{fcfa(x.p.price)} · reste {variantOf(x.p, x.color, x.size)?.stock ?? x.p.stock}</small></div>
            <div className="pos-sel">
              {colorsOf(x.p).length > 0 && (
                <select value={x.color} onChange={(e) => upd(i, { color: e.target.value, size: defaultSize(x.p, e.target.value) })} aria-label="Couleur">
                  {colorsOf(x.p).map((c) => <option key={c.name} disabled={c.stock < 1}>{c.name}</option>)}
                </select>
              )}
              {sizesFor(x.p, x.color).some((s) => s.size) && (
                <select value={x.size ?? ''} onChange={(e) => upd(i, { size: e.target.value })} aria-label="Taille">
                  {sizesFor(x.p, x.color).map((s) => <option key={s.size} value={s.size} disabled={s.stock < 1}>{s.size}{s.stock < 1 ? ' (épuisé)' : ''}</option>)}
                </select>
              )}
            </div>
            <div className="qty">
              <button onClick={() => upd(i, { qty: x.qty - 1 })} aria-label="Moins">−</button><span>{x.qty}</span>
              <button onClick={() => upd(i, { qty: Math.min(x.qty + 1, variantOf(x.p, x.color, x.size)?.stock ?? x.p.stock) })} aria-label="Plus">+</button>
            </div>
          </div>
        ))}

        <div className="form">
          <div className="two">
            <label>Client (facultatif)<input value={c.name} onChange={set('name')} placeholder="Nom" /></label>
            <label>Téléphone<input value={c.phone} onChange={set('phone')} type="tel" placeholder="76 …" /></label>
          </div>
          <div className="two">
            <label>Remise (FCFA)<input type="number" min="0" step="500" value={c.discount} onChange={set('discount')} placeholder="0" /></label>
            <label>Paiement<select value={c.method} onChange={set('method')}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
          </div>
          <label>Montant reçu maintenant (FCFA)<input type="number" min="0" value={c.paid} onChange={set('paid')} placeholder={`${total} (tout)`} /></label>
          <div className="sums">
            <div><span>Sous-total</span><span>{fcfa(sub)}</span></div>
            {disc > 0 && <div className="green"><span>Remise</span><span>-{fcfa(disc)}</span></div>}
            <div className="grand"><span>Total</span><span>{fcfa(total)}</span></div>
            <div><span>Reçu</span><span>{fcfa(paid)}</span></div>
            {reste > 0 && <div className="credit"><span>Reste à payer (crédit)</span><span>{fcfa(reste)}</span></div>}
          </div>
          <button className="btn" disabled={!lines.length || busy} onClick={validate}>
            {busy ? 'Enregistrement…' : reste > 0 ? `Valider la vente à crédit · ${fcfa(total)}` : `Valider la vente · ${fcfa(total)}`}
          </button>
        </div>
      </section>

      {receipt && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setReceipt(null)}>
          <div className="drawer">
            <div className="done">
              <div className="okmark">✓</div>
              <p>Vente n°{receipt.id} enregistrée : <b>{fcfa(receipt.total)}</b></p>
              <p className="mute">{receipt.reste > 0 ? `Reçu ${fcfa(receipt.paid)} · reste ${fcfa(receipt.reste)} à suivre dans « Crédits ».` : 'Payée en totalité. Le stock est à jour.'}</p>
              <button className="btn ghost" onClick={() => downloadInvoice(receipt.order)}>Imprimer le reçu (PDF)</button>
              <button className="btn" onClick={() => setReceipt(null)}>Nouvelle vente</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
