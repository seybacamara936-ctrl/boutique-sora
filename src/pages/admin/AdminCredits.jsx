import { useMemo, useState } from 'react'
import { fcfa } from '../../lib/supabase'
import { dateFr } from '../Account'
import PaymentModal from './PaymentModal'

const wa = (phone) => phone.replace(/\D/g, '').replace(/^(?!223)(\d{8})$/, '223$1')

// Ventes non soldées, regroupées par client (dettes)
export default function AdminCredits({ orders, onChange }) {
  const [pay, setPay] = useState(null)

  const groups = useMemo(() => {
    const g = {}
    orders
      .filter((o) => o.status !== 'annulee' && o.amount_paid < o.total && (o.channel === 'magasin' || o.status === 'livree'))
      .forEach((o) => {
        const k = (o.phone || '-') + '|' + o.customer_name
        ;(g[k] ||= { name: o.customer_name, phone: o.phone, list: [], due: 0, oldest: o.created_at })
        g[k].list.push(o); g[k].due += o.total - o.amount_paid
        if (o.created_at < g[k].oldest) g[k].oldest = o.created_at
      })
    return Object.values(g).sort((a, b) => b.due - a.due)
  }, [orders])

  const total = groups.reduce((a, x) => a + x.due, 0)
  const days = (d) => Math.floor((Date.now() - new Date(d)) / 864e5)

  return (
    <>
      <div className="kpis">
        <div className="kpi"><small>Total à recevoir</small><b>{fcfa(total)}</b><span>{groups.length} client{groups.length > 1 ? 's' : ''} doi{groups.length > 1 ? 'vent' : 't'} de l’argent</span></div>
      </div>
      <p className="mute small">Une vente apparaît ici si elle n’est pas entièrement payée : vente en boutique à crédit, ou commande en ligne livrée mais pas encaissée.</p>
      {!groups.length && <div className="empty">Aucun crédit en cours. 🎉</div>}
      {groups.map((g) => (
        <div className="box order" key={g.phone + g.name}>
          <div className="order-top">
            <div><b>{g.name}</b><small>{g.phone} · plus ancienne dette : {days(g.oldest)} jour{days(g.oldest) > 1 ? 's' : ''}</small></div>
            <div className="right"><strong className="bad">{fcfa(g.due)}</strong><span className="unpaid">à recevoir</span></div>
          </div>
          {g.list.map((o) => (
            <div className="credit-row" key={o.id}>
              <span>n°{o.id} · {dateFr(o.created_at)} · total {fcfa(o.total)} · payé {fcfa(o.amount_paid)}</span>
              <b>reste {fcfa(o.total - o.amount_paid)}</b>
              <button className="ghost small" onClick={() => setPay(o)}>Encaisser</button>
            </div>
          ))}
          {g.phone && g.phone !== '-' && (
            <a className="btn ghost wa-remind" target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/${wa(g.phone)}?text=` + encodeURIComponent(`Bonjour ${g.name}, petit rappel amical de SORA Collection : il reste ${fcfa(g.due)} à régler sur tes achats. Tu peux payer par Orange Money, Moov Money ou en boutique. Merci !`)}>
              Envoyer un rappel WhatsApp
            </a>
          )}
        </div>
      ))}
      {pay && <PaymentModal order={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); onChange() }} />}
    </>
  )
}
