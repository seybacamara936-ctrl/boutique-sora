import { useMemo, useState } from 'react'
import { fcfa } from '../../lib/supabase'

const DAY = 864e5
const startOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const PERIODS = {
  today: { label: 'Aujourd’hui', from: () => startOf(new Date()) },
  week: { label: '7 jours', from: () => new Date(startOf(new Date()) - 6 * DAY) },
  month: { label: 'Ce mois', from: () => { const d = startOf(new Date()); d.setDate(1); return d } },
  d30: { label: '30 jours', from: () => new Date(startOf(new Date()) - 29 * DAY) },
  all: { label: 'Tout', from: () => new Date(0) },
}
const dayKey = (d) => new Date(d).toLocaleDateString('fr-CA') // AAAA-MM-JJ en heure locale

// Tableau de bord : ventes, bénéfices, dépenses, crédits, par période
export default function AdminDashboard({ orders, payments, expenses, costs, products, clients }) {
  const [period, setPeriod] = useState('month')

  const s = useMemo(() => {
    const from = PERIODS[period].from()
    const inP = (d) => new Date(d) >= from
    const valid = orders.filter((o) => o.status !== 'annulee')
    const sales = valid.filter((o) => inP(o.created_at))
    const cost = (pid) => costs[pid] ?? 0

    const ca = sales.reduce((a, o) => a + o.total, 0)
    const fees = sales.reduce((a, o) => a + (o.delivery_fee || 0), 0)
    const cogs = sales.reduce((a, o) => a + o.order_items.reduce((b, x) => b + x.qty * cost(x.product_id), 0), 0)
    const dep = expenses.filter((e) => new Date(e.spent_on + 'T12:00') >= from).reduce((a, e) => a + e.amount, 0)
    const enc = payments.filter((p) => inP(p.created_at)).reduce((a, p) => a + p.amount, 0)
    const credits = valid.filter((o) => o.amount_paid < o.total && (o.channel === 'magasin' || o.status === 'livree'))
    const dues = credits.reduce((a, o) => a + o.total - o.amount_paid, 0)
    const brut = ca - fees - cogs // les frais de livraison reversés au livreur ne sont pas un bénéfice

    // ventes par jour (14 derniers jours max pour rester lisible)
    const days = Math.min(period === 'all' ? 30 : Math.ceil((Date.now() - from) / DAY), 31)
    const series = Array.from({ length: Math.max(days, 1) }, (_, i) => {
      const d = new Date(startOf(new Date()) - (days - 1 - i) * DAY)
      const k = dayKey(d)
      const v = valid.filter((o) => dayKey(o.created_at) === k).reduce((a, o) => a + o.total, 0)
      return { k, d, v }
    })
    const max = Math.max(1, ...series.map((x) => x.v))

    const top = {}
    sales.forEach((o) => o.order_items.forEach((x) => {
      const t = (top[x.name] ||= { q: 0, marge: 0 })
      t.q += x.qty; t.marge += x.qty * (x.unit_price - cost(x.product_id))
    }))

    return {
      ca, cogs, brut, dep, net: brut - dep, enc, dues, credits: credits.length,
      count: sales.length, online: sales.filter((o) => o.channel !== 'magasin').length,
      shop: sales.filter((o) => o.channel === 'magasin').length,
      pending: orders.filter((o) => o.status === 'en_attente').length,
      series, max,
      top: Object.entries(top).sort((a, b) => b[1].q - a[1].q).slice(0, 6),
      low: products.filter((p) => p.active && p.stock <= 5).sort((a, b) => a.stock - b.stock),
      noCost: products.filter((p) => !(costs[p.id] > 0)).length,
    }
  }, [period, orders, payments, expenses, costs, products])

  return (
    <>
      <div className="chips">
        {Object.entries(PERIODS).map(([k, p]) => <button key={k} className={'chip' + (period === k ? ' on' : '')} onClick={() => setPeriod(k)}>{p.label}</button>)}
      </div>
      <div className="kpis">
        <div className="kpi"><small>Chiffre d’affaires</small><b>{fcfa(s.ca)}</b><span>{s.count} ventes · {s.online} en ligne, {s.shop} en boutique</span></div>
        <div className="kpi"><small>Bénéfice net</small><b className={s.net < 0 ? 'neg' : ''}>{fcfa(s.net)}</b><span>marge {fcfa(s.brut)} − dépenses {fcfa(s.dep)}</span></div>
        <div className="kpi"><small>Encaissé</small><b>{fcfa(s.enc)}</b><span>paiements reçus sur la période</span></div>
        <div className="kpi"><small>Crédits à recevoir</small><b>{fcfa(s.dues)}</b><span>{s.credits} vente{s.credits > 1 ? 's' : ''} non soldée{s.credits > 1 ? 's' : ''}</span></div>
      </div>
      {s.noCost > 0 && <div className="alert err banner">{s.noCost} produit{s.noCost > 1 ? 's n’ont' : ' n’a'} pas de prix d’achat : le bénéfice est surestimé. Complète-les dans l’onglet Produits.</div>}

      <section className="box chart">
        <h3>Ventes par jour</h3>
        <div className="cols">
          {s.series.map((x) => (
            <div className="col" key={x.k} title={`${x.d.toLocaleDateString('fr-FR')} : ${fcfa(x.v)}`}>
              <i style={{ height: (x.v / s.max) * 100 + '%' }} />
              <small>{x.d.getDate()}</small>
            </div>
          ))}
        </div>
        <p className="tiny left">Meilleur jour : {fcfa(s.max === 1 ? 0 : s.max)} · survole une barre pour le détail</p>
      </section>

      <div className="fingrid">
        <section className="box">
          <h3>Compte de résultat</h3>
          <div className="pl">
            <div><span>Chiffre d’affaires</span><b>{fcfa(s.ca)}</b></div>
            <div><span>− Coût des articles vendus</span><b>{fcfa(s.cogs)}</b></div>
            <div><span>− Frais de livraison facturés</span><b>{fcfa(s.ca - s.cogs - s.brut)}</b></div>
            <div className="sub"><span>= Marge brute</span><b>{fcfa(s.brut)}</b></div>
            <div><span>− Dépenses</span><b>{fcfa(s.dep)}</b></div>
            <div className="grand"><span>= Bénéfice net</span><b className={s.net < 0 ? 'neg' : ''}>{fcfa(s.net)}</b></div>
          </div>
        </section>
        <section className="box">
          <h3>Meilleures ventes</h3>
          {!s.top.length ? <p className="mute">Pas de vente sur la période.</p> : s.top.map(([n, t]) => (
            <div className="bar" key={n}><span>{n}</span><i style={{ width: (t.q / s.top[0][1].q) * 100 + '%' }} /><b>{t.q}</b></div>
          ))}
        </section>
        <section className="box">
          <h3>À réapprovisionner</h3>
          {!s.low.length ? <p className="mute">Tout est en stock.</p> : s.low.map((p) => (
            <div className="lowrow" key={p.id}><span>{p.name}</span><b className={p.stock ? 'warn' : 'bad'}>{p.stock} en stock</b></div>
          ))}
          <p className="tiny left">{clients} client{clients > 1 ? 's' : ''} inscrit{clients > 1 ? 's' : ''} · {s.pending} commande{s.pending > 1 ? 's' : ''} en attente</p>
        </section>
      </div>
    </>
  )
}
