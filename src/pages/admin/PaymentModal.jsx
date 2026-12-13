import { useState } from 'react'
import { supabase, fcfa, errMsg } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'

export const METHODS = ['Espèces', 'Orange Money', 'Moov Money', 'Carte', 'Virement']

// Enregistre un paiement (acompte ou solde) sur une commande
export default function PaymentModal({ order, onClose, onDone }) {
  const { toast } = useShop()
  const reste = order.total - order.amount_paid
  const [amount, setAmount] = useState(reste)
  const [method, setMethod] = useState(METHODS[0])
  const [busy, setBusy] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    const a = Math.round(+amount)
    if (!(a > 0) || a > reste) return toast(`Montant entre 1 et ${fcfa(reste)}`)
    setBusy(true)
    const { error } = await supabase.from('payments').insert({ order_id: order.id, amount: a, method })
    setBusy(false)
    if (error) return toast(errMsg(error))
    toast(a === reste ? `Commande n°${order.id} soldée` : `${fcfa(a)} encaissés, reste ${fcfa(reste - a)}`)
    onDone()
  }

  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="drawer form" onSubmit={save}>
        <div className="mh"><h3>Encaisser un paiement</h3><button type="button" className="close" onClick={onClose} aria-label="Fermer">✕</button></div>
        <p className="mute">Commande n°{order.id} · {order.customer_name}<br />Total {fcfa(order.total)} · déjà payé {fcfa(order.amount_paid)} · <b>reste {fcfa(reste)}</b></p>
        <label>Montant reçu (FCFA)<input type="number" min="1" max={reste} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <div className="chips">
          {[reste, Math.round(reste / 2 / 500) * 500].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map((v) => (
            <button type="button" key={v} className={'chip' + (+amount === v ? ' on' : '')} onClick={() => setAmount(v)}>{v === reste ? 'Tout le reste' : 'La moitié'} · {fcfa(v)}</button>
          ))}
        </div>
        <label>Moyen de paiement<select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <button className="btn" disabled={busy}>{busy ? 'Enregistrement…' : `Encaisser ${fcfa(+amount || 0)}`}</button>
      </form>
    </div>
  )
}
