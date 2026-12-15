import { useEffect, useMemo, useState, useCallback } from 'react'
import { supabase, fcfa, img, errMsg } from '../lib/supabase'
import { downloadInvoice, exportOrders } from '../lib/invoice'
import AdminLooks from './admin/AdminLooks'
import AdminSettings from './admin/AdminSettings'
import AdminDashboard from './admin/AdminDashboard'
import AdminPOS from './admin/AdminPOS'
import AdminCredits from './admin/AdminCredits'
import AdminExpenses from './admin/AdminExpenses'
import PaymentModal from './admin/PaymentModal'
import ProductEditor from './admin/ProductEditor'
import { colorsOf, variantLabel } from '../lib/variants'
import { useShop } from '../context/ShopContext'
import { STATUS } from '../lib/config'
import { dateFr } from './Account'


export default function Admin() {
  const { toast } = useShop()
  const [tab, setTab] = useState('dash')
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [clients, setClients] = useState(0)
  const [filter, setFilter] = useState('tout')
  const [edit, setEdit] = useState(null) // produit en cours d'édition
  const [confirmDel, setConfirmDel] = useState(null)
  const [payments, setPayments] = useState([])
  const [expenses, setExpenses] = useState([])
  const [costs, setCosts] = useState({}) // product_id -> prix d'achat
  const [pay, setPay] = useState(null)

  const load = useCallback(async () => {
    const [o, p, c, pa, ex, co] = await Promise.all([
      supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
      supabase.from('products').select('*, product_variants(*), product_images(*)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
      supabase.from('expenses').select('*').order('spent_on', { ascending: false }),
      supabase.from('product_costs').select('*'),
    ])
    setOrders(o.data || []); setProducts(p.data || []); setClients(c.count || 0)
    setPayments(pa.data || []); setExpenses(ex.data || [])
    setCosts(Object.fromEntries((co.data || []).map((x) => [x.product_id, x.cost_price])))
  }, [])

  useEffect(() => { load() }, [load])

  // Temps réel : une nouvelle commande apparaît sans recharger la page
  useEffect(() => {
    const ch = supabase.channel('admin-orders')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, () => {
        toast('🔔 Nouvelle commande reçue')
        setTimeout(load, 800)
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load, toast])

  const stats = useMemo(() => ({ pending: orders.filter((o) => o.status === 'en_attente').length }), [orders])

  const setStatus = async (o, status) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', o.id)
    if (error) return toast(errMsg(error))
    setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, status } : x)))
    toast(`Commande n°${o.id} : ${STATUS[status]}`)
  }

  const del = async (p) => {
    const { error } = await supabase.from('products').delete().eq('id', p.id)
    setConfirmDel(null)
    if (error) return toast(errMsg(error))
    toast('Produit supprimé'); load()
  }

  const shown = filter === 'tout' ? orders : orders.filter((o) => o.status === filter)
  const waClient = (o) => `https://wa.me/${o.phone.replace(/\D/g, '').replace(/^(?!223)(\d{8})$/, '223$1')}?text=` +
    encodeURIComponent(`Bonjour ${o.customer_name}, merci pour ta commande n°${o.id} (${fcfa(o.total)}). `)

  return (
    <main className="page admin">
      <div className="page-head"><h1>Espace admin</h1></div>
      <div className="tabs">
        {[['dash', 'Tableau de bord'], ['pos', 'Caisse'], ['orders', `Commandes${stats.pending ? ` (${stats.pending})` : ''}`], ['credits', 'Crédits'], ['expenses', 'Dépenses'], ['products', 'Produits'], ['looks', 'Looks'], ['settings', 'Réglages']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'dash' && <AdminDashboard orders={orders} payments={payments} expenses={expenses} costs={costs} products={products} clients={clients} onTab={setTab} />}
      {tab === 'pos' && <AdminPOS products={products.filter((p) => p.active)} onDone={load} />}
      {tab === 'credits' && <AdminCredits orders={orders} onChange={load} />}
      {tab === 'expenses' && <AdminExpenses expenses={expenses} onChange={load} />}

      {tab === 'orders' && (
        <>
          <div className="chips">
            {['tout', ...Object.keys(STATUS)].map((s) => (
              <button key={s} className={'chip' + (filter === s ? ' on' : '')} onClick={() => setFilter(s)}>
                {s === 'tout' ? 'Toutes' : STATUS[s]} ({s === 'tout' ? orders.length : orders.filter((o) => o.status === s).length})
              </button>
            ))}
          </div>
          <button className="btn ghost add-btn" onClick={() => exportOrders(shown).catch((e) => toast(errMsg(e)))} disabled={!shown.length}>Exporter ces commandes (Excel)</button>
          {!shown.length && <div className="empty">Aucune commande ici.</div>}
          {shown.map((o) => (
            <div className="box order" key={o.id}>
              <div className="order-top">
                <div><b>n°{o.id} · {o.customer_name}</b> <span className={'chan ' + o.channel}>{o.channel === 'magasin' ? 'Boutique' : 'En ligne'}</span><small>{dateFr(o.created_at)} · {o.phone} · {o.delivery_zone ? o.delivery_zone + ' · ' : ''}{o.address} · {o.payment}</small></div>
                <div className="right"><strong>{fcfa(o.total)}</strong>{o.paid ? <span className="paid">Payée</span> : o.amount_paid > 0 ? <span className="unpaid">Reste {fcfa(o.total - o.amount_paid)}</span> : <span className="unpaid">Non payée</span>}</div>
              </div>
              <ul className="order-lines">{o.order_items.map((x) => <li key={x.id}>{x.qty} × {x.name} <span className="mute">· {variantLabel(x.color, x.size)} · {fcfa(x.unit_price)}</span></li>)}</ul>
              {(o.discount > 0 || o.delivery_fee > 0) && <p className="mute small">Sous-total {fcfa(o.subtotal)}{o.discount > 0 && ` · code ${o.promo_code} -${fcfa(o.discount)}`} · livraison {fcfa(o.delivery_fee)}</p>}
              <div className="order-act">
                <select value={o.status} onChange={(e) => setStatus(o, e.target.value)} aria-label="Statut">
                  {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                {!o.paid && o.status !== 'annulee' && <button className="btn ghost" onClick={() => setPay(o)}>Encaisser</button>}
                <button className="btn ghost" onClick={() => downloadInvoice(o)}>Facture PDF</button>
                <a className="btn ghost" href={waClient(o)} target="_blank" rel="noopener noreferrer">Écrire au client sur WhatsApp</a>
              </div>
            </div>
          ))}
        </>
      )}

      {tab === 'products' && (
        <>
          <button className="btn add-btn" onClick={() => setEdit({})}>+ Nouveau produit</button>
          <div className="ptable">
            {products.map((p) => (
              <div className={'prow' + (p.active ? '' : ' off')} key={p.id}>
                <div className="thumb" style={{ backgroundImage: `url(${img(p.image_url)})` }} />
                <div><b>{p.name}</b><small>{p.featured && '★ coup de cœur · '}{p.category} · {p.sizes.join(' ')}{p.active ? '' : ' · masqué'}</small>
                  {colorsOf(p).length > 0 && <span className="card-colors">{colorsOf(p).map((c) => <i key={c.name} style={{ background: c.hex }} title={`${c.name} : ${c.stock}`} />)}</span>}
                  {p.product_variants?.some((v) => v.stock === 0) && <small className="warn">Épuisé en : {p.product_variants.filter((v) => v.stock === 0).map((v) => [v.color, v.size].filter(Boolean).join(' ')).slice(0, 4).join(', ')}{p.product_variants.filter((v) => v.stock === 0).length > 4 ? '…' : ''}</small>}</div>
                <span>{fcfa(p.price)}<small>{costs[p.id] ? `achat ${fcfa(costs[p.id])} · marge ${Math.round(((p.price - costs[p.id]) / p.price) * 100)} %` : 'prix d’achat manquant'}</small></span>
                <span className={p.stock <= 5 ? 'warn' : ''}>{p.stock} en stock</span>
                <div className="prow-act">
                  <button className="ghost small" onClick={() => setEdit(p)}>Modifier</button>
                  <button className="ghost small danger" onClick={() => setConfirmDel(p)}>Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'looks' && <AdminLooks products={products} />}
      {tab === 'settings' && <AdminSettings />}

      {edit && <ProductEditor product={edit.id ? edit : null} cost={edit.id ? costs[edit.id] : ''} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load() }} />}

      {pay && <PaymentModal order={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); load() }} />}

      {confirmDel && (
        <div className="veil on">
          <div className="drawer">
            <h3>Supprimer « {confirmDel.name} » ?</h3>
            <p className="mute">Il disparaîtra aussi des looks et des favoris. Les anciennes commandes gardent son nom. Pour le cacher sans le supprimer, décoche plutôt « Visible ».</p>
            <div className="two">
              <button className="btn ghost" onClick={() => setConfirmDel(null)}>Annuler</button>
              <button className="btn danger" onClick={() => del(confirmDel)}>Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
