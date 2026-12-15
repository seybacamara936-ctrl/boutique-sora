import { useMemo, useState } from 'react'
import { fcfa } from '../../lib/supabase'
import { STATUS, STATUS_FLOW } from '../../lib/config'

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
const num = (n) => Math.round(n || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0)

// Écart en % avec la période précédente (null si rien à comparer)
const delta = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null)

const since = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 6e4)
  if (m < 1) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

function Delta({ v }) {
  if (v === null || v === undefined) return null
  const up = v >= 0
  return <span className={'ck-delta ' + (up ? 'up' : 'down')}>{up ? '▲' : '▼'} {Math.abs(v)} %</span>
}

// Petite courbe sous les chiffres clés
function Spark({ data }) {
  if (data.length < 2) return null
  const max = Math.max(1, ...data)
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - (v / max) * 24}`).join(' ')
  return (
    <svg className="ck-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// Courbe des ventes par jour, avec lecture au doigt ou à la souris
function AreaChart({ series }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...series.map((x) => x.v))
  const n = series.length
  const X = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100)
  const Y = (v) => 96 - (v / max) * 86
  const line = series.map((x, i) => `${i ? 'L' : 'M'}${X(i)},${Y(x.v)}`).join(' ')
  const area = `${line} L100,100 L0,100 Z`
  const cur = hover ?? n - 1
  const step = Math.ceil(n / 6)
  const total = sum(series, (x) => x.v)

  return (
    <>
      <div className="ck-readout">
        <span>{series[cur].d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <b>{num(series[cur].v)} <small>FCFA</small></b>
        <em>{series[cur].c} vente{series[cur].c > 1 ? 's' : ''}</em>
      </div>
      <div className="ck-area" onPointerLeave={() => setHover(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="ckFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--ck-acc)" stopOpacity=".42" />
              <stop offset="100%" stopColor="var(--ck-acc)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} className="ck-gridline" vectorEffect="non-scaling-stroke" />)}
          <path d={area} fill="url(#ckFill)" />
          <path d={line} className="ck-line" vectorEffect="non-scaling-stroke" />
          <line x1={X(cur)} x2={X(cur)} y1="0" y2="100" className="ck-cursor" vectorEffect="non-scaling-stroke" />
        </svg>
        <i className="ck-dot" style={{ left: X(cur) + '%', top: Y(series[cur].v) + '%' }} />
        <div className="ck-hit">
          {series.map((x, i) => (
            <button key={x.k} type="button" aria-label={`${x.d.toLocaleDateString('fr-FR')} : ${fcfa(x.v)}`}
              onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} />
          ))}
        </div>
      </div>
      <div className="ck-axis">
        {series.map((x, i) => <span key={x.k}>{(i % step === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= step / 2) ? x.d.getDate() : ''}</span>)}
      </div>
      {total === 0 && <p className="ck-empty">Aucune vente sur ces jours. La courbe se remplira avec les prochaines commandes.</p>}
    </>
  )
}

// Anneau : part du chiffre d'affaires en ligne et en boutique
function Donut({ parts }) {
  const total = sum(parts, (p) => p.v)
  const R = 40, C = 2 * Math.PI * R
  const segs = parts.map((p, i) => ({ ...p, len: total ? (p.v / total) * C : 0, off: total ? (sum(parts.slice(0, i), (x) => x.v) / total) * C : 0 }))
  return (
    <div className="ck-donut">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} className="ck-ring" />
        {segs.filter((p) => p.len > 0).map((p) => (
          <circle key={p.k} cx="50" cy="50" r={R} className={'ck-seg-' + p.k} strokeDasharray={`${p.len} ${C - p.len}`} strokeDashoffset={-p.off} />
        ))}
      </svg>
      <div className="ck-donut-mid"><b>{total ? Math.round((parts[0].v / total) * 100) : 0} %</b><small>en ligne</small></div>
    </div>
  )
}

// Tableau de bord : ventes, bénéfices, dépenses, crédits, par période
export default function AdminDashboard({ orders, payments, expenses, costs, products, clients, onTab }) {
  const [period, setPeriod] = useState('month')

  const s = useMemo(() => {
    const from = PERIODS[period].from()
    const now = Date.now()
    const span = now - from
    const prevFrom = new Date(from - span)
    const inP = (d) => new Date(d) >= from
    const inPrev = (d) => { const t = new Date(d); return t >= prevFrom && t < from }
    const valid = orders.filter((o) => o.status !== 'annulee')
    const sales = valid.filter((o) => inP(o.created_at))
    const prevSales = period === 'all' ? [] : valid.filter((o) => inPrev(o.created_at))
    const cost = (pid) => costs[pid] ?? 0

    const money = (list) => {
      const ca = sum(list, (o) => o.total)
      const fees = sum(list, (o) => o.delivery_fee || 0)
      const cogs = sum(list, (o) => sum(o.order_items, (x) => x.qty * cost(x.product_id)))
      return { ca, fees, cogs, brut: ca - fees - cogs } // les frais de livraison reversés au livreur ne sont pas un bénéfice
    }
    const m = money(sales)
    const pm = money(prevSales)
    const dep = sum(expenses.filter((e) => new Date(e.spent_on + 'T12:00') >= from), (e) => e.amount)
    const prevDep = sum(expenses.filter((e) => inPrev(e.spent_on + 'T12:00')), (e) => e.amount)
    const enc = sum(payments.filter((p) => inP(p.created_at)), (p) => p.amount)
    const credits = valid.filter((o) => o.amount_paid < o.total && (o.channel === 'magasin' || o.status === 'livree'))
    const dues = sum(credits, (o) => o.total - o.amount_paid)

    // ventes par jour : au moins 7 jours pour que la courbe parle, 31 au plus
    const days = Math.min(Math.max(period === 'all' ? 30 : Math.ceil(span / DAY), 7), 31)
    const series = Array.from({ length: days }, (_, i) => {
      const d = new Date(startOf(new Date()) - (days - 1 - i) * DAY)
      const k = dayKey(d)
      const day = valid.filter((o) => dayKey(o.created_at) === k)
      return { k, d, v: sum(day, (o) => o.total), c: day.length }
    })

    const top = {}
    sales.forEach((o) => o.order_items.forEach((x) => {
      const t = (top[x.name] ||= { q: 0, ca: 0 })
      t.q += x.qty; t.ca += x.qty * x.unit_price
    }))

    const inPeriod = orders.filter((o) => inP(o.created_at))
    const online = sales.filter((o) => o.channel !== 'magasin')
    const shop = sales.filter((o) => o.channel === 'magasin')
    const active = products.filter((p) => p.active)

    return {
      ...m, dep, net: m.brut - dep, enc, dues, credits: credits.length,
      dCa: delta(m.ca, pm.ca), dNet: delta(m.brut - dep, pm.brut - prevDep), dCount: delta(sales.length, prevSales.length),
      count: sales.length, basket: sales.length ? m.ca / sales.length : 0,
      channels: [{ k: 'online', l: 'En ligne', v: sum(online, (o) => o.total), c: online.length }, { k: 'shop', l: 'Boutique', v: sum(shop, (o) => o.total), c: shop.length }],
      flow: [...STATUS_FLOW, 'annulee'].map((k) => ({ k, l: STATUS[k], c: inPeriod.filter((o) => o.status === k).length })),
      pending: orders.filter((o) => o.status === 'en_attente').length,
      series,
      recent: orders.slice(0, 5),
      top: Object.entries(top).sort((a, b) => b[1].q - a[1].q).slice(0, 5),
      low: active.filter((p) => p.stock <= 5).sort((a, b) => a.stock - b.stock),
      out: active.filter((p) => p.stock === 0).length,
      stockValue: sum(active, (p) => p.stock * (costs[p.id] || 0)),
      units: sum(active, (p) => p.stock),
      noCost: products.filter((p) => !(costs[p.id] > 0)).length,
    }
  }, [period, orders, payments, expenses, costs, products])

  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const flowMax = Math.max(1, ...s.flow.map((f) => f.c))

  return (
    <div className="cockpit">
      <header className="ck-head">
        <div>
          <p className="ck-eyebrow"><span className="ck-live" /> En direct · {today}</p>
          <h2>Centre de pilotage</h2>
        </div>
        <div className="ck-periods" role="tablist" aria-label="Période">
          {Object.entries(PERIODS).map(([k, p]) => (
            <button key={k} type="button" role="tab" aria-selected={period === k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{p.label}</button>
          ))}
        </div>
      </header>

      {s.noCost > 0 && <div className="ck-alert">⚠ {s.noCost} produit{s.noCost > 1 ? 's n’ont' : ' n’a'} pas de prix d’achat : le bénéfice est surestimé. Complète-les dans l’onglet Produits.</div>}

      <div className="ck-kpis">
        <div className="ck-kpi hero">
          <small>Chiffre d’affaires</small>
          <b>{num(s.ca)}<em>FCFA</em></b>
          <p><Delta v={s.dCa} /> {s.count} vente{s.count > 1 ? 's' : ''}</p>
          <Spark data={s.series.map((x) => x.v)} />
        </div>
        <div className="ck-kpi">
          <small>Bénéfice net</small>
          <b className={s.net < 0 ? 'neg' : ''}>{num(s.net)}<em>FCFA</em></b>
          <p><Delta v={s.dNet} /> marge {s.ca ? Math.round((s.net / s.ca) * 100) : 0} %</p>
        </div>
        <div className="ck-kpi">
          <small>Commandes</small>
          <b>{s.count}</b>
          <p><Delta v={s.dCount} /> panier moyen {num(s.basket)} FCFA</p>
        </div>
        <div className="ck-kpi">
          <small>Crédits à recevoir</small>
          <b className={s.dues ? 'warn' : ''}>{num(s.dues)}<em>FCFA</em></b>
          <p>{s.credits} non soldée{s.credits > 1 ? 's' : ''} · encaissé {num(s.enc)} FCFA</p>
        </div>
      </div>

      <div className="ck-grid">
        <section className="ck-card ck-wide">
          <div className="ck-card-head"><h3>Ventes par jour</h3><span className="ck-tag">FCFA</span></div>
          <AreaChart series={s.series} />
        </section>

        <section className="ck-card">
          <div className="ck-card-head"><h3>Canaux de vente</h3></div>
          <Donut parts={s.channels} />
          <ul className="ck-legend">
            {s.channels.map((c) => <li key={c.k}><i className={'ck-sw-' + c.k} />{c.l}<b>{num(c.v)} FCFA</b><small>{c.c} vente{c.c > 1 ? 's' : ''}</small></li>)}
          </ul>
        </section>

        <section className="ck-card">
          <div className="ck-card-head"><h3>Suivi des commandes</h3>{s.pending > 0 && <span className="ck-tag hot">{s.pending} à traiter</span>}</div>
          <ul className="ck-flow">
            {s.flow.map((f) => (
              <li key={f.k} className={'ck-f-' + f.k}><span>{f.l}</span><i><u style={{ width: (f.c / flowMax) * 100 + '%' }} /></i><b>{f.c}</b></li>
            ))}
          </ul>
        </section>

        <section className="ck-card ck-wide">
          <div className="ck-card-head"><h3>Dernières commandes</h3>{onTab && <button type="button" className="ck-link" onClick={() => onTab('orders')}>Tout voir →</button>}</div>
          {!s.recent.length ? <p className="ck-empty">Pas encore de commande.</p> : (
            <ul className="ck-recent">
              {s.recent.map((o) => (
                <li key={o.id}>
                  <span className="ck-id">n°{o.id}</span>
                  <span className="ck-who"><b>{o.customer_name}</b><small>{since(o.created_at)} · {o.channel === 'magasin' ? 'Boutique' : 'En ligne'}</small></span>
                  <span className={'ck-pill ck-f-' + o.status}>{STATUS[o.status]}</span>
                  <b className="ck-amt">{num(o.total)} <small>FCFA</small></b>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ck-card">
          <div className="ck-card-head"><h3>Meilleures ventes</h3></div>
          {!s.top.length ? <p className="ck-empty">Pas de vente sur la période.</p> : (
            <ol className="ck-top">
              {s.top.map(([n, t], i) => (
                <li key={n}><span className="ck-rank">{String(i + 1).padStart(2, '0')}</span><span className="ck-name">{n}<i><u style={{ width: (t.q / s.top[0][1].q) * 100 + '%' }} /></i></span><b>{t.q}</b></li>
              ))}
            </ol>
          )}
        </section>

        <section className="ck-card">
          <div className="ck-card-head"><h3>Stock à surveiller</h3>{s.out > 0 && <span className="ck-tag bad">{s.out} épuisé{s.out > 1 ? 's' : ''}</span>}</div>
          <div className="ck-stockstats"><div><b>{s.units}</b><small>pièces en stock</small></div><div><b>{num(s.stockValue)}</b><small>FCFA de valeur d’achat</small></div></div>
          {!s.low.length ? <p className="ck-empty">Tout est bien en stock.</p> : (
            <ul className="ck-low">
              {s.low.slice(0, 6).map((p) => (
                <li key={p.id}><span>{p.name}</span><i><u className={p.stock ? '' : 'zero'} style={{ width: Math.max(p.stock / 5, 0.04) * 100 + '%' }} /></i><b className={p.stock ? 'warn' : 'bad'}>{p.stock}</b></li>
              ))}
              {s.low.length > 6 && <li className="ck-more">+ {s.low.length - 6} autre{s.low.length - 6 > 1 ? 's' : ''}{onTab && <button type="button" className="ck-link" onClick={() => onTab('products')}>Voir les produits →</button>}</li>}
            </ul>
          )}
        </section>

        <section className="ck-card">
          <div className="ck-card-head"><h3>Compte de résultat</h3></div>
          <div className="ck-pl">
            <div><span>Chiffre d’affaires</span><b>{num(s.ca)}</b></div>
            <div><span>− Coût des articles</span><b>{num(s.cogs)}</b></div>
            <div><span>− Livraisons facturées</span><b>{num(s.fees)}</b></div>
            <div className="sub"><span>= Marge brute</span><b>{num(s.brut)}</b></div>
            <div><span>− Dépenses</span><b>{num(s.dep)}</b></div>
            <div className="grand"><span>= Bénéfice net</span><b className={s.net < 0 ? 'neg' : ''}>{num(s.net)} FCFA</b></div>
          </div>
          <p className="ck-foot">{clients} client{clients > 1 ? 's' : ''} inscrit{clients > 1 ? 's' : ''}</p>
        </section>
      </div>
    </div>
  )
}
