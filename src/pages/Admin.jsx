import { useEffect, useMemo, useState, useCallback } from 'react'
import { supabase, fcfa, img, errMsg, uploadPhoto } from '../lib/supabase'
import { downloadInvoice, exportOrders } from '../lib/invoice'
import AdminLooks from './admin/AdminLooks'
import AdminSettings from './admin/AdminSettings'
import { useShop } from '../context/ShopContext'
import { CATEGORIES, STATUS } from '../lib/config'
import { dateFr } from './Account'

const EMPTY = { name: '', category: 'Haut', price: '', stock: '', sizes: 'S, M, L, XL', image_url: '', description: '', active: true }

export default function Admin() {
  const { toast } = useShop()
  const [tab, setTab] = useState('dash')
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [clients, setClients] = useState(0)
  const [filter, setFilter] = useState('tout')
  const [edit, setEdit] = useState(null) // produit en cours d'édition
  const [confirmDel, setConfirmDel] = useState(null)

  const load = useCallback(async () => {
    const [o, p, c] = await Promise.all([
      supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
      supabase.from('products').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
    ])
    setOrders(o.data || []); setProducts(p.data || []); setClients(c.count || 0)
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

  const stats = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'annulee')
    const top = {}
    valid.forEach((o) => o.order_items.forEach((x) => { top[x.name] = (top[x.name] || 0) + x.qty }))
    return {
      ca: valid.reduce((a, o) => a + o.total, 0),
      pending: orders.filter((o) => o.status === 'en_attente').length,
      count: orders.length,
      top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5),
      low: products.filter((p) => p.active && p.stock <= 5),
    }
  }, [orders, products])

  const setStatus = async (o, status) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', o.id)
    if (error) return toast(errMsg(error))
    setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, status } : x)))
    toast(`Commande n°${o.id} : ${STATUS[status]}`)
  }

  const saveProduct = async (e) => {
    e.preventDefault()
    const row = {
      name: edit.name.trim(), category: edit.category, price: +edit.price || 0, stock: +edit.stock || 0,
      sizes: edit.sizes.split(',').map((s) => s.trim()).filter(Boolean), image_url: edit.image_url || null, active: edit.active,
      description: edit.description?.trim() || null,
    }
    if (!row.name) return toast('Le nom est obligatoire')
    const { error } = edit.id
      ? await supabase.from('products').update(row).eq('id', edit.id)
      : await supabase.from('products').insert(row)
    if (error) return toast(errMsg(error))
    toast(edit.id ? 'Produit mis à jour' : 'Produit ajouté')
    setEdit(null); load()
  }

  const upload = async (file) => {
    try {
      toast('Envoi de la photo…')
      const url = await uploadPhoto(file)
      setEdit((v) => ({ ...v, image_url: url }))
      toast('Photo envoyée')
    } catch (e) { toast(errMsg(e)) }
  }

  const togglePaid = async (o) => {
    const v = { paid: !o.paid, paid_at: !o.paid ? new Date().toISOString() : null }
    const { error } = await supabase.from('orders').update(v).eq('id', o.id)
    if (error) return toast(errMsg(error))
    setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, ...v } : x)))
    toast(v.paid ? `Commande n°${o.id} marquée payée` : 'Paiement retiré')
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
        {[['dash', 'Tableau de bord'], ['orders', `Commandes${stats.pending ? ` (${stats.pending})` : ''}`], ['products', 'Produits'], ['looks', 'Looks'], ['settings', 'Livraison, promos et paiement']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'dash' && (
        <>
          <div className="kpis">
            <div className="kpi"><small>Chiffre d’affaires</small><b>{fcfa(stats.ca)}</b><span>hors commandes annulées</span></div>
            <div className="kpi"><small>Commandes</small><b>{stats.count}</b><span>{stats.pending} en attente</span></div>
            <div className="kpi"><small>Clients inscrits</small><b>{clients}</b><span>comptes créés</span></div>
            <div className="kpi"><small>Stock faible</small><b>{stats.low.length}</b><span>articles à 5 ou moins</span></div>
          </div>
          <div className="acc-grid">
            <section className="box">
              <h3>Articles les plus vendus</h3>
              {!stats.top.length ? <p className="mute">Pas encore de ventes.</p> : stats.top.map(([n, q]) => (
                <div className="bar" key={n}><span>{n}</span><i style={{ width: (q / stats.top[0][1]) * 100 + '%' }} /><b>{q}</b></div>
              ))}
            </section>
            <section className="box">
              <h3>À réapprovisionner</h3>
              {!stats.low.length ? <p className="mute">Tout est en stock.</p> : stats.low.map((p) => (
                <div className="lowrow" key={p.id}><span>{p.name}</span><b className={p.stock ? 'warn' : 'bad'}>{p.stock} en stock</b></div>
              ))}
            </section>
          </div>
        </>
      )}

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
                <div><b>n°{o.id} · {o.customer_name}</b><small>{dateFr(o.created_at)} · {o.phone} · {o.delivery_zone ? o.delivery_zone + ' · ' : ''}{o.address} · {o.payment}</small></div>
                <div className="right"><strong>{fcfa(o.total)}</strong>{o.paid ? <span className="paid">Payée</span> : <span className="unpaid">Non payée</span>}</div>
              </div>
              <ul className="order-lines">{o.order_items.map((x) => <li key={x.id}>{x.qty} × {x.name} <span className="mute">· taille {x.size} · {fcfa(x.unit_price)}</span></li>)}</ul>
              {(o.discount > 0 || o.delivery_fee > 0) && <p className="mute small">Sous-total {fcfa(o.subtotal)}{o.discount > 0 && ` · code ${o.promo_code} -${fcfa(o.discount)}`} · livraison {fcfa(o.delivery_fee)}</p>}
              <div className="order-act">
                <select value={o.status} onChange={(e) => setStatus(o, e.target.value)} aria-label="Statut">
                  {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button className="btn ghost" onClick={() => togglePaid(o)}>{o.paid ? 'Annuler « payée »' : 'Marquer payée'}</button>
                <button className="btn ghost" onClick={() => downloadInvoice(o)}>Facture PDF</button>
                <a className="btn ghost" href={waClient(o)} target="_blank" rel="noopener noreferrer">Écrire au client sur WhatsApp</a>
              </div>
            </div>
          ))}
        </>
      )}

      {tab === 'products' && (
        <>
          <button className="btn add-btn" onClick={() => setEdit({ ...EMPTY })}>+ Nouveau produit</button>
          <div className="ptable">
            {products.map((p) => (
              <div className={'prow' + (p.active ? '' : ' off')} key={p.id}>
                <div className="thumb" style={{ backgroundImage: `url(${img(p.image_url)})` }} />
                <div><b>{p.name}</b><small>{p.category} · {p.sizes.join(' ')}{p.active ? '' : ' · masqué'}</small></div>
                <span>{fcfa(p.price)}</span>
                <span className={p.stock <= 5 ? 'warn' : ''}>{p.stock} en stock</span>
                <div className="prow-act">
                  <button className="ghost small" onClick={() => setEdit({ ...p, sizes: p.sizes.join(', '), image_url: p.image_url || '', description: p.description || '' })}>Modifier</button>
                  <button className="ghost small danger" onClick={() => setConfirmDel(p)}>Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'looks' && <AdminLooks products={products} />}
      {tab === 'settings' && <AdminSettings />}

      {edit && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="drawer form" onSubmit={saveProduct}>
            <div className="mh"><h3>{edit.id ? 'Modifier le produit' : 'Nouveau produit'}</h3><button type="button" className="close" onClick={() => setEdit(null)} aria-label="Fermer">✕</button></div>
            <div className="photo-edit">
              <div className="thumb big" style={{ backgroundImage: edit.image_url ? `url(${img(edit.image_url)})` : 'none' }}>{!edit.image_url && 'Pas de photo'}</div>
              <label className="btn ghost file">Choisir une photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files[0])} /></label>
            </div>
            <label>Nom<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></label>
            <div className="two">
              <label>Catégorie<select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label>Prix (FCFA)<input type="number" min="0" step="500" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} required /></label>
            </div>
            <div className="two">
              <label>Stock<input type="number" min="0" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: e.target.value })} required /></label>
              <label>Tailles (séparées par des virgules)<input value={edit.sizes} onChange={(e) => setEdit({ ...edit, sizes: e.target.value })} /></label>
            </div>
            <label>Description<textarea rows={3} value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Matière, coupe, conseils de style…" /></label>
            <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Visible dans la boutique</label>
            <button className="btn">Enregistrer</button>
          </form>
        </div>
      )}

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
