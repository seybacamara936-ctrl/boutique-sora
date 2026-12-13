import { useEffect, useState } from 'react'
import { supabase, fcfa, errMsg } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useShop } from '../context/ShopContext'
import { STATUS, STATUS_FLOW } from '../lib/config'

export const dateFr = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function Steps({ status }) {
  if (status === 'annulee') return <div className="steps"><span className="st cancel">Annulée</span></div>
  const k = STATUS_FLOW.indexOf(status)
  return (
    <div className="steps">
      {STATUS_FLOW.map((s, i) => <span key={s} className={'st' + (i <= k ? ' on' : '')}>{STATUS[s]}</span>)}
    </div>
  )
}

export default function Account() {
  const { user, profile, reloadProfile, signOut } = useAuth()
  const { toast } = useShop()
  const [f, setF] = useState({ full_name: '', phone: '', address: '' })
  const [orders, setOrders] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile) setF({ full_name: profile.full_name || '', phone: profile.phone || '', address: profile.address || '' })
  }, [profile])

  useEffect(() => {
    supabase.from('orders').select('*, order_items(*)').eq('user_id', user.id).order('created_at', { ascending: false })
      .then(({ data }) => setOrders(data || []))
  }, [user.id])

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.from('profiles').update(f).eq('id', user.id)
    setBusy(false)
    if (error) return toast(errMsg(error))
    await reloadProfile()
    toast('Profil enregistré')
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <main className="page account">
      <div className="page-head"><h1>Mon compte</h1><p className="mute">{user.email} · <button className="link" onClick={signOut}>Déconnexion</button></p></div>
      <div className="acc-grid">
        <form className="box form" onSubmit={save}>
          <h3>Mes informations</h3>
          <p className="mute small">Elles remplissent automatiquement tes commandes.</p>
          <label>Nom complet<input value={f.full_name} onChange={set('full_name')} autoComplete="name" /></label>
          <label>Téléphone<input value={f.phone} onChange={set('phone')} type="tel" autoComplete="tel" /></label>
          <label>Quartier ou adresse<input value={f.address} onChange={set('address')} autoComplete="street-address" /></label>
          <button className="btn" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </form>
        <section>
          <h3>Mes commandes</h3>
          {!orders ? <p className="mute">Chargement…</p> : !orders.length ? (
            <div className="empty">Tu n’as pas encore passé de commande.</div>
          ) : orders.map((o) => (
            <div className="box order" key={o.id}>
              <div className="order-top">
                <div><b>Commande n°{o.id}</b><small>{dateFr(o.created_at)} · {o.payment}</small></div>
                <strong>{fcfa(o.total)}</strong>
              </div>
              <Steps status={o.status} />
              <ul className="order-lines">
                {o.order_items.map((x) => <li key={x.id}>{x.qty} × {x.name} <span className="mute">· taille {x.size}</span></li>)}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </main>
  )
}
