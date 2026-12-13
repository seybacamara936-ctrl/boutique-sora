import { useEffect, useState, useRef } from 'react'
import { supabase, img, errMsg, uploadPhoto } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'

// Gestion des looks : photo du mannequin, articles portés et points sur la photo
export default function AdminLooks({ products }) {
  const { toast } = useShop()
  const [looks, setLooks] = useState([])
  const [edit, setEdit] = useState(null) // { id?, name, image_url, position, active, items:[{product_id,pin_x,pin_y}] }
  const [sel, setSel] = useState(0) // article dont on place le point
  const [del, setDel] = useState(null)
  const box = useRef(null)

  const load = () => supabase.from('looks').select('*, look_items(product_id,pin_x,pin_y,position)').order('position')
    .then(({ data }) => setLooks(data || []))
  useEffect(() => { load() }, [])

  const open = (l) => {
    setSel(0)
    setEdit(l ? {
      ...l, items: [...l.look_items].sort((a, b) => a.position - b.position).map(({ product_id, pin_x, pin_y }) => ({ product_id, pin_x: +pin_x, pin_y: +pin_y })),
    } : { name: '', image_url: '', position: looks.length + 1, active: true, items: [] })
  }

  const place = (e) => {
    if (!edit.items[sel]) return toast('Ajoute d’abord un article au look')
    const r = box.current.getBoundingClientRect()
    const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10
    const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10
    setEdit({ ...edit, items: edit.items.map((it, i) => (i === sel ? { ...it, pin_x: x, pin_y: y } : it)) })
    if (sel < edit.items.length - 1) setSel(sel + 1)
  }

  const addItem = (pid) => {
    if (!pid || edit.items.some((i) => i.product_id === +pid)) return
    const items = [...edit.items, { product_id: +pid, pin_x: 50, pin_y: [30, 64, 95, 50][edit.items.length] ?? 50 }]
    setEdit({ ...edit, items }); setSel(items.length - 1)
  }

  const save = async (e) => {
    e.preventDefault()
    if (!edit.name.trim() || !edit.image_url) return toast('Il faut un nom et une photo')
    const row = { name: edit.name.trim(), image_url: edit.image_url, position: +edit.position || 0, active: edit.active }
    let id = edit.id
    if (id) {
      const { error } = await supabase.from('looks').update(row).eq('id', id)
      if (error) return toast(errMsg(error))
    } else {
      const { data, error } = await supabase.from('looks').insert(row).select('id').single()
      if (error) return toast(errMsg(error))
      id = data.id
    }
    await supabase.from('look_items').delete().eq('look_id', id)
    if (edit.items.length) {
      const { error } = await supabase.from('look_items').insert(edit.items.map((it, i) => ({ look_id: id, ...it, position: i + 1 })))
      if (error) return toast(errMsg(error))
    }
    toast('Look enregistré'); setEdit(null); load()
  }

  const remove = async (l) => {
    const { error } = await supabase.from('looks').delete().eq('id', l.id)
    setDel(null)
    if (error) return toast(errMsg(error))
    toast('Look supprimé'); load()
  }

  const pname = (id) => products.find((p) => p.id === id)?.name || 'Article supprimé'

  return (
    <>
      <div className="toolbar">
        <button className="btn add-btn" onClick={() => open(null)}>+ Nouveau look</button>
        <p className="mute small">Astuce : utilise une photo PNG détourée (fond transparent), en pied, de face.</p>
      </div>
      <div className="lookgrid">
        {looks.map((l) => (
          <div className={'lookcard' + (l.active ? '' : ' off')} key={l.id}>
            <div className="lookimg" style={{ backgroundImage: `url(${img(l.image_url)})` }} />
            <b>{l.position}. {l.name}</b>
            <small className="mute">{l.look_items.length} article{l.look_items.length > 1 ? 's' : ''}{l.active ? '' : ' · masqué'}</small>
            <div className="prow-act">
              <button className="ghost small" onClick={() => open(l)}>Modifier</button>
              <button className="ghost small danger" onClick={() => setDel(l)}>Supprimer</button>
            </div>
          </div>
        ))}
      </div>

      {edit && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="drawer wide form" onSubmit={save}>
            <div className="mh"><h3>{edit.id ? 'Modifier le look' : 'Nouveau look'}</h3><button type="button" className="close" onClick={() => setEdit(null)} aria-label="Fermer">✕</button></div>
            <div className="looked">
              <div>
                {edit.image_url ? (
                  <div className="pinbox" ref={box} onClick={place}>
                    <img src={img(edit.image_url)} alt="" draggable="false" />
                    {edit.items.map((it, i) => (
                      <span key={it.product_id} className={'apin' + (i === sel ? ' on' : '')} style={{ left: it.pin_x + '%', top: it.pin_y + '%' }}>{i + 1}</span>
                    ))}
                  </div>
                ) : <div className="pinbox empty">Pas encore de photo</div>}
                <label className="btn ghost file">{edit.image_url ? 'Changer la photo' : 'Choisir la photo du mannequin'}
                  <input type="file" accept="image/png,image/webp,image/jpeg" onChange={async (e) => {
                    try { toast('Envoi de la photo…'); const url = await uploadPhoto(e.target.files[0]); setEdit((v) => ({ ...v, image_url: url })); toast('Photo envoyée') } catch (er) { toast(errMsg(er)) }
                  }} />
                </label>
              </div>
              <div className="form">
                <label>Nom du look<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="ex. Studio Day" required /></label>
                <div className="two">
                  <label>Ordre dans le carrousel<input type="number" min="0" value={edit.position} onChange={(e) => setEdit({ ...edit, position: e.target.value })} /></label>
                  <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Visible</label>
                </div>
                <b className="small">Articles portés</b>
                <p className="mute small">Sélectionne un article, puis clique sur la photo pour placer son point.</p>
                {edit.items.map((it, i) => (
                  <div key={it.product_id} className={'itrow' + (i === sel ? ' on' : '')} onClick={() => setSel(i)}>
                    <span className="apin static">{i + 1}</span>
                    <span>{pname(it.product_id)}</span>
                    <button type="button" className="rm" onClick={(e) => { e.stopPropagation(); setEdit({ ...edit, items: edit.items.filter((_, j) => j !== i) }); setSel(0) }} aria-label="Retirer">✕</button>
                  </div>
                ))}
                <select value="" onChange={(e) => addItem(e.target.value)} aria-label="Ajouter un article">
                  <option value="">+ Ajouter un article…</option>
                  {products.filter((p) => !edit.items.some((i) => i.product_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="btn">Enregistrer le look</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {del && (
        <div className="veil on">
          <div className="drawer">
            <h3>Supprimer le look « {del.name} » ?</h3>
            <p className="mute">Les articles restent dans la boutique. Pour le cacher sans le supprimer, décoche plutôt « Visible ».</p>
            <div className="two"><button className="btn ghost" onClick={() => setDel(null)}>Annuler</button><button className="btn danger" onClick={() => remove(del)}>Supprimer</button></div>
          </div>
        </div>
      )}
    </>
  )
}
