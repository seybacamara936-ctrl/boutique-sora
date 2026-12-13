import { useState } from 'react'
import { supabase, fcfa, img, errMsg, uploadPhoto } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'
import { CATEGORIES } from '../../lib/config'

const PRESETS = [['Noir', '#141413'], ['Blanc', '#f4f3ef'], ['Gris', '#9a9a96'], ['Beige', '#d9c9a8'], ['Marron', '#6b4a33'], ['Vert', '#3f5b3a'], ['Bleu', '#3d5a80'], ['Bordeaux', '#6d1f2c'], ['Rouge', '#b3261e'], ['Jaune', '#e3b23c']]
const key = (c, s) => `${c ?? ''}|${s ?? ''}`

// Création / modification d'un produit : infos, photos, couleurs, tailles et stock par variante
export default function ProductEditor({ product, cost, onClose, onSaved }) {
  const { toast } = useShop()
  const p = product || {}
  const vs = p.product_variants || []
  const [f, setF] = useState({
    name: p.name || '', category: p.category || 'Haut', price: p.price ?? '', cost: cost ?? '',
    description: p.description || '', active: p.active ?? true, featured: !!p.featured,
    sizes: (p.sizes?.length ? p.sizes : ['S', 'M', 'L', 'XL']).join(', '),
  })
  const [colors, setColors] = useState(() => {
    const m = new Map()
    ;[...vs].sort((a, b) => a.position - b.position).forEach((v) => v.color && !m.has(v.color) && m.set(v.color, v.color_hex || '#cccccc'))
    return [...m].map(([name, hex]) => ({ name, hex }))
  })
  const [stock, setStock] = useState(() => Object.fromEntries(vs.map((v) => [key(v.color, v.size), v.stock])))
  const [photos, setPhotos] = useState(() => {
    const l = [...(p.product_images || [])].sort((a, b) => a.position - b.position).map(({ id, url, color }) => ({ id, url, color }))
    return l.length || !p.image_url ? l : [{ url: p.image_url, color: null }]
  })
  const [busy, setBusy] = useState(false)
  const [newColor, setNewColor] = useState({ name: '', hex: '#141413' })

  const sizes = f.sizes.split(',').map((s) => s.trim()).filter(Boolean)
  const rows = colors.length ? colors.map((c) => c.name) : [null]
  const cols = sizes.length ? sizes : [null]
  const total = rows.reduce((a, c) => a + cols.reduce((b, s) => b + (+stock[key(c, s)] || 0), 0), 0)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const addColor = (name, hex) => {
    name = name.trim()
    if (!name || colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) return
    // la 1re couleur reprend le stock « sans couleur » existant
    if (!colors.length) setStock((st) => Object.fromEntries(Object.entries(st).map(([k, v]) => (k.startsWith('|') ? [name + k, v] : [k, v]))))
    setColors([...colors, { name, hex }]); setNewColor({ name: '', hex: '#141413' })
  }
  const removeColor = (name) => {
    setColors(colors.filter((c) => c.name !== name))
    setPhotos(photos.map((ph) => (ph.color === name ? { ...ph, color: null } : ph)))
  }

  const upload = async (files) => {
    for (const file of files) {
      try { toast('Envoi de la photo…'); const url = await uploadPhoto(file); setPhotos((l) => [...l, { url, color: null }]) } catch (e) { toast(errMsg(e)) }
    }
    toast('Photos ajoutées')
  }
  const move = (i, d) => setPhotos((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })

  const save = async (e) => {
    e.preventDefault()
    if (!f.name.trim()) return toast('Le nom est obligatoire')
    setBusy(true)
    try {
      const row = {
        name: f.name.trim(), category: f.category, price: +f.price || 0, description: f.description.trim() || null,
        active: f.active, featured: f.featured, sizes, image_url: photos[0]?.url || null,
      }
      const { data: saved, error } = p.id
        ? await supabase.from('products').update(row).eq('id', p.id).select('id').single()
        : await supabase.from('products').insert(row).select('id').single()
      if (error) throw error
      const pid = saved.id

      await supabase.from('product_costs').upsert({ product_id: pid, cost_price: +f.cost || 0, updated_at: new Date().toISOString() })

      // variantes : mise à jour, ajout, suppression
      const wanted = []
      rows.forEach((c, ci) => cols.forEach((s, si) => wanted.push({
        color: c, color_hex: c ? colors.find((x) => x.name === c).hex : null, size: s,
        stock: Math.max(0, Math.round(+stock[key(c, s)] || 0)), position: ci * 100 + si,
      })))
      const existing = p.id ? vs : []
      const match = (v, w) => (v.color ?? null) === w.color && (v.size ?? null) === w.size
      for (const w of wanted) {
        const old = existing.find((v) => match(v, w))
        const { error: er } = old
          ? await supabase.from('product_variants').update(w).eq('id', old.id)
          : await supabase.from('product_variants').insert({ ...w, product_id: pid })
        if (er) throw er
      }
      const gone = existing.filter((v) => !wanted.some((w) => match(v, w))).map((v) => v.id)
      if (gone.length) { const { error: er } = await supabase.from('product_variants').delete().in('id', gone); if (er) throw er }

      // photos
      const keep = photos.filter((ph) => ph.id).map((ph) => ph.id)
      const oldIds = (p.product_images || []).map((x) => x.id).filter((x) => !keep.includes(x))
      if (oldIds.length) await supabase.from('product_images').delete().in('id', oldIds)
      for (const [i, ph] of photos.entries()) {
        const r = { url: ph.url, color: ph.color || null, position: i }
        const { error: er } = ph.id ? await supabase.from('product_images').update(r).eq('id', ph.id) : await supabase.from('product_images').insert({ ...r, product_id: pid })
        if (er) throw er
      }
      toast(p.id ? 'Produit mis à jour' : 'Produit ajouté')
      onSaved()
    } catch (er) { toast(errMsg(er)) }
    setBusy(false)
  }

  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="drawer wide form" onSubmit={save}>
        <div className="mh"><h3>{p.id ? 'Modifier le produit' : 'Nouveau produit'}</h3><button type="button" className="close" onClick={onClose} aria-label="Fermer">✕</button></div>

        <div className="pe-grid">
          <div className="form">
            <label>Nom<input value={f.name} onChange={set('name')} required /></label>
            <div className="two">
              <label>Catégorie<select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label>Prix de vente (FCFA)<input type="number" min="0" step="500" value={f.price} onChange={set('price')} required /></label>
            </div>
            <label>Prix d’achat (FCFA) · visible par toi seul<input type="number" min="0" step="100" value={f.cost} onChange={set('cost')} placeholder="Achat + transport + douane" /></label>
            {+f.price > 0 && +f.cost > 0 && <p className="tiny left">Marge : {fcfa(f.price - f.cost)} par article ({Math.round(((f.price - f.cost) / f.price) * 100)} %)</p>}
            <label>Description<textarea rows={3} value={f.description} onChange={set('description')} placeholder="Matière, coupe, conseils de style…" /></label>
            <label className="check"><input type="checkbox" checked={f.featured} onChange={set('featured')} /> Coup de cœur (page d’accueil)</label>
            <label className="check"><input type="checkbox" checked={f.active} onChange={set('active')} /> Visible dans la boutique</label>
          </div>

          <div className="form">
            <b className="small">Photos <span className="mute">· la 1re est la photo principale</span></b>
            <div className="pe-photos">
              {photos.map((ph, i) => (
                <div className="pe-photo" key={ph.url + i}>
                  <div className="thumb" style={{ backgroundImage: `url(${img(ph.url)})` }}>{i === 0 && <i>★</i>}</div>
                  {colors.length > 0 && (
                    <select value={ph.color || ''} onChange={(e) => setPhotos(photos.map((x, j) => (j === i ? { ...x, color: e.target.value || null } : x)))} aria-label="Couleur de la photo">
                      <option value="">Toutes</option>{colors.map((c) => <option key={c.name}>{c.name}</option>)}
                    </select>
                  )}
                  <div className="pe-act">
                    <button type="button" onClick={() => move(i, -1)} aria-label="Avancer">←</button>
                    <button type="button" onClick={() => move(i, 1)} aria-label="Reculer">→</button>
                    <button type="button" className="danger" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label="Retirer">✕</button>
                  </div>
                </div>
              ))}
              <label className="pe-add">+ Photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => upload([...e.target.files])} /></label>
            </div>
          </div>
        </div>

        <div className="pe-var">
          <b className="small">Couleurs</b>
          <div className="pe-colors">
            {colors.map((c) => (
              <span className="pe-chip" key={c.name}><i style={{ background: c.hex }} />{c.name}
                <input type="color" value={c.hex} onChange={(e) => setColors(colors.map((x) => (x.name === c.name ? { ...x, hex: e.target.value } : x)))} aria-label={`Teinte ${c.name}`} />
                <button type="button" onClick={() => removeColor(c.name)} aria-label={`Retirer ${c.name}`}>✕</button></span>
            ))}
            {!colors.length && <span className="mute small">Aucune couleur : le produit existe en une seule couleur.</span>}
          </div>
          <div className="pe-newcolor">
            <input value={newColor.name} onChange={(e) => setNewColor({ ...newColor, name: e.target.value })} placeholder="Nouvelle couleur" aria-label="Nom de la couleur"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addColor(newColor.name, newColor.hex) } }} />
            <input type="color" value={newColor.hex} onChange={(e) => setNewColor({ ...newColor, hex: e.target.value })} aria-label="Teinte" />
            <button type="button" className="btn ghost" onClick={() => addColor(newColor.name, newColor.hex)}>Ajouter</button>
          </div>
          <div className="chips">
            {PRESETS.filter(([n]) => !colors.some((c) => c.name === n)).map(([n, h]) => (
              <button type="button" key={n} className="chip small" onClick={() => addColor(n, h)}><i className="dot" style={{ background: h }} />{n}</button>
            ))}
          </div>

          <label>Tailles (séparées par des virgules, vide = taille unique)<input value={f.sizes} onChange={set('sizes')} /></label>

          <b className="small">Stock par variante <span className="mute">· total {total}</span></b>
          <div className="scroll">
            <table className="stockgrid">
              <thead><tr><th />{cols.map((s) => <th key={s ?? 'u'}>{s ?? 'Unique'}</th>)}</tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c ?? 'none'}>
                    <th>{c ? <><i className="dot" style={{ background: colors.find((x) => x.name === c).hex }} />{c}</> : 'Stock'}</th>
                    {cols.map((s) => (
                      <td key={s ?? 'u'}>
                        <input type="number" min="0" value={stock[key(c, s)] ?? ''} placeholder="0" aria-label={`Stock ${c ?? ''} ${s ?? ''}`}
                          onChange={(e) => setStock({ ...stock, [key(c, s)]: e.target.value })} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <button className="btn" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer le produit'}</button>
      </form>
    </div>
  )
}
