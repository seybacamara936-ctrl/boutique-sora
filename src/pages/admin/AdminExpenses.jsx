import { useMemo, useState } from 'react'
import { supabase, fcfa, errMsg } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'

export const EXPENSE_CATS = ['Achat de stock', 'Transport et livraison', 'Loyer', 'Salaires', 'Publicité', 'Électricité et internet', 'Emballage', 'Autre']
const today = () => new Date().toLocaleDateString('fr-CA')

// Dépenses de la boutique, groupées par mois
export default function AdminExpenses({ expenses, onChange }) {
  const { toast } = useShop()
  const [f, setF] = useState({ spent_on: today(), category: EXPENSE_CATS[0], label: '', amount: '' })
  const [del, setDel] = useState(null)

  const months = useMemo(() => {
    const m = {}
    expenses.forEach((e) => {
      const k = e.spent_on.slice(0, 7)
      ;(m[k] ||= { k, list: [], total: 0, cats: {} })
      m[k].list.push(e); m[k].total += e.amount
      m[k].cats[e.category] = (m[k].cats[e.category] || 0) + e.amount
    })
    return Object.values(m).sort((a, b) => b.k.localeCompare(a.k))
  }, [expenses])

  const add = async (e) => {
    e.preventDefault()
    if (!f.label.trim() || !(+f.amount > 0)) return toast('Indique un libellé et un montant')
    const { error } = await supabase.from('expenses').insert({ ...f, label: f.label.trim(), amount: Math.round(+f.amount) })
    if (error) return toast(errMsg(error))
    toast('Dépense enregistrée'); setF({ ...f, label: '', amount: '' }); onChange()
  }
  const remove = async (x) => {
    const { error } = await supabase.from('expenses').delete().eq('id', x.id)
    setDel(null)
    if (error) return toast(errMsg(error))
    toast('Dépense supprimée'); onChange()
  }
  const monthName = (k) => new Date(k + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  return (
    <>
      <form className="box expform" onSubmit={add}>
        <h3>Nouvelle dépense</h3>
        <label>Date<input type="date" value={f.spent_on} onChange={(e) => setF({ ...f, spent_on: e.target.value })} required /></label>
        <label>Catégorie<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXPENSE_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Libellé<input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="ex. Commande Alibaba, carton de 50 t-shirts" required /></label>
        <label>Montant (FCFA)<input type="number" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></label>
        <button className="btn">Ajouter</button>
      </form>

      {!months.length && <div className="empty">Aucune dépense enregistrée.</div>}
      {months.map((m) => (
        <section className="box exp-month" key={m.k}>
          <div className="order-top"><h3>{monthName(m.k)}</h3><strong>{fcfa(m.total)}</strong></div>
          <div className="exp-cats">
            {Object.entries(m.cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
              <div className="bar" key={c}><span>{c}</span><i style={{ width: (v / m.total) * 100 + '%' }} /><b>{Math.round((v / m.total) * 100)}%</b></div>
            ))}
          </div>
          {m.list.map((x) => (
            <div className="credit-row" key={x.id}>
              <span>{new Date(x.spent_on + 'T12:00').toLocaleDateString('fr-FR')} · {x.category} · {x.label}</span>
              <b>{fcfa(x.amount)}</b>
              <button className="ghost small danger" onClick={() => setDel(x)} aria-label="Supprimer">✕</button>
            </div>
          ))}
        </section>
      ))}

      {del && (
        <div className="veil on">
          <div className="drawer">
            <h3>Supprimer cette dépense ?</h3>
            <p className="mute">{del.label} · {fcfa(del.amount)}</p>
            <div className="two"><button className="btn ghost" onClick={() => setDel(null)}>Annuler</button><button className="btn danger" onClick={() => remove(del)}>Supprimer</button></div>
          </div>
        </div>
      )}
    </>
  )
}
