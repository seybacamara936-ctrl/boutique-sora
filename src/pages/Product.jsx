import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase, fcfa, img, errMsg } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import { useAuth } from '../context/AuthContext'
import { CONFIG, SIZE_GUIDE } from '../lib/config'
import SizePicker, { ColorPicker } from '../components/SizePicker'
import { PRODUCT_SELECT, colorsOf, sizesFor, defaultColor, defaultSize, imagesFor, variantOf } from '../lib/variants'
import ProductCard from '../components/ProductCard'
import Stars, { avg } from '../components/Stars'
import { dateFr } from './Account'

export default function Product() {
  const { id } = useParams()
  const { user } = useAuth()
  const { addToCart, favs, toggleFav, toast } = useShop()
  const [p, setP] = useState(null)
  const [looks, setLooks] = useState([])
  const [similar, setSimilar] = useState([])
  const [reviews, setReviews] = useState([])
  const [canReview, setCanReview] = useState(false)
  const [size, setSize] = useState(null)
  const [color, setColor] = useState(null)
  const [view, setView] = useState(0)
  const [guide, setGuide] = useState(false)
  const [form, setForm] = useState({ rating: 5, comment: '' })
  const [busy, setBusy] = useState(false)

  const loadReviews = () =>
    supabase.from('reviews').select('*').eq('product_id', id).order('created_at', { ascending: false })
      .then(({ data }) => setReviews(data || []))

  useEffect(() => {
    setP(null); setView(0); window.scrollTo(0, 0)
    supabase.from('products').select(PRODUCT_SELECT).eq('id', id).maybeSingle().then(({ data }) => {
      setP(data || false)
      if (!data) return
      const c = defaultColor(data)
      setColor(c); setSize(defaultSize(data, c))
      supabase.from('products').select(PRODUCT_SELECT).eq('active', true).eq('category', data.category).neq('id', data.id).limit(4)
        .then(({ data: s }) => setSimilar(s || []))
    })
    supabase.from('look_items').select('look:looks(id,name,image_url,active)').eq('product_id', id)
      .then(({ data }) => setLooks((data || []).map((x) => x.look).filter((l) => l?.active)))
    if (user) supabase.rpc('can_review', { p_product: +id }).then(({ data }) => setCanReview(!!data))
    else setCanReview(false)
    loadReviews()
  }, [id, user])

  if (p === null) return <div className="center-load">Chargement…</div>
  if (p === false) return <main className="page"><div className="empty">Ce produit n’existe plus. <Link to="/boutique">Retour à la boutique</Link></div></main>

  const colors = colorsOf(p)
  const sizeList = sizesFor(p, color)
  const v = variantOf(p, color, size)
  const vstock = v ? v.stock : p.stock
  const own = imagesFor(p, color)
  const pics = [...own, ...looks.map((l) => l.image_url)].filter(Boolean)
  const pickColor = (c) => { setColor(c); setSize(defaultSize(p, c)); setView(0) }
  const mine = reviews.find((r) => user && r.user_id === user.id)
  const out = p.stock < 1
  const share = `https://wa.me/?text=` + encodeURIComponent(`Regarde ça chez ${CONFIG.brand} : ${p.name} à ${fcfa(p.price)} ${location.href}`)

  const sendReview = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { error } = mine
      ? await supabase.from('reviews').update({ rating: form.rating, comment: form.comment.trim() || null }).eq('id', mine.id)
      : await supabase.from('reviews').insert({ product_id: p.id, rating: form.rating, comment: form.comment.trim() || null })
    setBusy(false)
    if (error) return toast(errMsg(error))
    toast('Merci pour ton avis !'); setForm({ rating: 5, comment: '' }); loadReviews()
  }

  return (
    <main className="page product">
      <nav className="crumbs"><Link to="/boutique">Boutique</Link> / <span>{p.category}</span></nav>
      <div className="pgrid">
        <div className="gallery">
          <div className={'gmain' + (view >= own.length ? ' look' : '')} style={{ backgroundImage: `url(${img(pics[view])})` }} role="img" aria-label={p.name} />
          {pics.length > 1 && (
            <div className="gthumbs">
              {pics.map((u, i) => (
                <button key={u} className={'gthumb' + (i === view ? ' on' : '') + (i >= own.length ? ' look' : '')} style={{ backgroundImage: `url(${img(u)})` }} onClick={() => setView(i)} aria-label={i >= own.length ? 'Vu dans un look' : `Photo ${i + 1}`} />
              ))}
            </div>
          )}
          {looks.length > 0 && <p className="tiny left">Vu dans : {looks.map((l) => l.name).join(', ')}</p>}
        </div>

        <div className="pinfo">
          <small className="mute">{CONFIG.brand} · {p.category}</small>
          <h1>{p.name}</h1>
          <div className="pmeta">
            <strong>{fcfa(p.price)}</strong>
            {reviews.length > 0 && <a href="#avis" onClick={(e) => { e.preventDefault(); document.getElementById('avis').scrollIntoView({ behavior: 'smooth' }) }}><Stars value={avg(reviews)} count={reviews.length} /></a>}
          </div>
          {p.description && <p className="desc">{p.description}</p>}

          {colors.length > 0 && (
            <>
              <div className="sizehead"><span>Couleur : <b>{color}</b></span></div>
              <ColorPicker colors={colors} value={color} onChange={pickColor} />
            </>
          )}
          {sizeList.some((x) => x.size) ? <>
          <div className="sizehead"><span>Taille</span>{SIZE_GUIDE[p.category] && <button className="link" onClick={() => setGuide(!guide)}>{guide ? 'Masquer le guide' : 'Guide des tailles'}</button>}</div>
          <SizePicker sizes={sizeList} value={size} onChange={setSize} />
          {guide && SIZE_GUIDE[p.category] && (
            <table className="guide">
              <thead><tr>{SIZE_GUIDE[p.category].head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{SIZE_GUIDE[p.category].rows.map((r) => <tr key={r[0]} className={r[0] === size ? 'on' : ''}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
            </table>
          )}
 </> : <p className="mute small">Taille unique</p>}
          <p className={'stockline ' + (vstock < 1 ? 'bad' : vstock <= 3 ? 'warn' : '')}>
            {out ? 'Épuisé pour le moment' : vstock < 1 ? 'Cette taille est épuisée, choisis-en une autre' : vstock <= 3 ? `Plus que ${vstock} dans cette taille` : 'En stock · livraison à Bamako'}
          </p>
          <div className="pactions">
            <button className="btn" disabled={out || vstock < 1} onClick={() => addToCart(p, size, 1, false, color)}>{out ? 'Épuisé' : 'Ajouter au sac'}</button>
            <button className={'btn ghost heartbtn' + (favs.has(p.id) ? ' on' : '')} onClick={() => toggleFav(p.id)} aria-pressed={favs.has(p.id)} aria-label={favs.has(p.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'} title={favs.has(p.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}>♥</button>
          </div>
          <Link className="btn ghost" to={`/cabine?p=${p.id}`}>Voir les looks avec cet article</Link>
          <a className="btn ghost" href={share} target="_blank" rel="noopener noreferrer">Partager sur WhatsApp</a>
        </div>
      </div>

      <section className="reviews" id="avis">
        <div className="rhead">
          <h2>Avis clients</h2>
          {reviews.length > 0 && <span><Stars value={avg(reviews)} size={18} /> <b>{avg(reviews).toFixed(1)}</b> <span className="mute">sur 5 · {reviews.length} avis</span></span>}
        </div>
        {canReview ? (
          <form className="box form rform" onSubmit={sendReview}>
            <b>{mine ? 'Modifier ton avis' : 'Tu as reçu cet article : donne ton avis'}</b>
            <Stars value={form.rating} onPick={(rating) => setForm({ ...form, rating })} size={26} />
            <textarea value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} maxLength={600} rows={3} placeholder="Qualité, taille, confort…" aria-label="Ton commentaire" />
            <button className="btn" disabled={busy}>{busy ? 'Envoi…' : 'Publier mon avis'}</button>
          </form>
        ) : (
          <p className="mute small">Seuls les clients qui ont reçu cet article peuvent le noter.</p>
        )}
        {!reviews.length && <div className="empty">Pas encore d’avis sur cet article.</div>}
        {reviews.map((r) => (
          <div className="review" key={r.id}>
            <div><Stars value={r.rating} /> <b>{r.author_name}</b> <span className="mute small">· {dateFr(r.created_at).split(' à')[0]}</span></div>
            {r.comment && <p>{r.comment}</p>}
          </div>
        ))}
      </section>

      {similar.length > 0 && (
        <section className="similar">
          <h2>Dans le même style</h2>
          <div className="grid">{similar.map((s) => <ProductCard key={s.id} p={s} />)}</div>
        </section>
      )}
    </main>
  )
}
