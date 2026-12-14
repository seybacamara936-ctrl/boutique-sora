import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase, fcfa, img, errMsg } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import { useAuth } from '../context/AuthContext'
import { PRODUCT_SELECT, defaultColor, defaultSize, mainImage } from '../lib/variants'

const IDEAS = [
  'Tenue décontractée pour le week-end',
  'Look streetwear tout en noir',
  'Tenue chic mais simple pour un anniversaire',
  'Un look confortable pour la fac, moins de 40 000 FCFA',
]
const WAIT = ['L’IA prépare la cabine…', 'Elle ajuste les vêtements…', 'Elle soigne les détails…', 'Presque prêt…']

// Réduit la photo du client (max 1024 px) dans le navigateur avant l'envoi
const shrink = (file) => new Promise((res, rej) => {
  const im = new Image()
  im.onload = () => {
    const k = Math.min(1, 1024 / Math.max(im.width, im.height))
    const c = document.createElement('canvas')
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
    URL.revokeObjectURL(im.src)
    res(c.toDataURL('image/jpeg', 0.85))
  }
  im.onerror = () => rej(new Error('Photo illisible'))
  im.src = URL.createObjectURL(file)
})

export default function Cabine() {
  const { isAdmin } = useAuth()
  const { addToCart, toast, setCartOpen } = useShop()
  const [params] = useSearchParams()
  const [tab, setTab] = useState('essai')
  const [products, setProducts] = useState([])
  const [looks, setLooks] = useState([])
  const [settings, setSettings] = useState(null)
  const [used, setUsed] = useState(0)
  const [cat, setCat] = useState('Tout')
  const [picked, setPicked] = useState(() => (params.get('p') ? [+params.get('p')] : []))
  const [who, setWho] = useState({ kind: 'mannequin', look: null, photo: null, consent: false })
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [err, setErr] = useState('')
  const [result, setResult] = useState(null)
  const resRef = useRef(null)

  useEffect(() => {
    supabase.from('products').select(PRODUCT_SELECT).eq('active', true).gt('stock', 0).order('created_at', { ascending: false })
      .then(({ data }) => setProducts(data || []))
    supabase.from('looks').select('id,name,image_url').eq('active', true).order('position')
      .then(({ data }) => { setLooks(data || []); setWho((w) => ({ ...w, look: w.look ?? data?.[0]?.id ?? null })) })
    supabase.from('shop_settings').select('tryon_enabled, tryon_daily_limit').maybeSingle().then(({ data }) => setSettings(data || {}))
    const since = new Date(); since.setUTCHours(0, 0, 0, 0)
    supabase.from('tryons').select('id', { count: 'exact', head: true }).gte('created_at', since.toISOString()).neq('status', 'erreur')
      .then(({ count }) => setUsed(count || 0))
  }, [])

  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => setStep((s) => Math.min(s + 1, WAIT.length - 1)), 9000)
    return () => clearInterval(t)
  }, [busy])

  const limit = settings?.tryon_daily_limit ?? 5
  const left = isAdmin ? Infinity : Math.max(0, limit - used)
  const cats = ['Tout', ...new Set(products.map((p) => p.category))]
  const shown = useMemo(() => products.filter((p) => cat === 'Tout' || p.category === cat), [products, cat])
  const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= 5 ? (toast('5 articles maximum'), l) : [...l, id]))
  const byId = (id) => products.find((p) => p.id === id)

  const onPhoto = async (f) => {
    if (!f) return
    try { setWho({ ...who, kind: 'photo', photo: await shrink(f) }) } catch (e) { toast(errMsg(e)) }
  }

  const ready = (tab === 'essai' ? picked.length > 0 : prompt.trim().length >= 3) &&
    (who.kind === 'mannequin' ? who.look : who.photo && who.consent) && left > 0

  const go = async () => {
    setBusy(true); setStep(0); setErr(''); setResult(null)
    const body = {
      mode: tab, prompt: tab === 'styliste' ? prompt : undefined,
      product_ids: tab === 'essai' ? picked : undefined,
      look_id: who.kind === 'mannequin' ? who.look : undefined,
      photo: who.kind === 'photo' ? who.photo : undefined,
      consent: who.kind === 'photo' ? who.consent : undefined,
    }
    const { data, error } = await supabase.functions.invoke('essayage', { body })
    setBusy(false)
    if (error) {
      let m = error.message
      try { m = (await error.context.json()).error || m } catch { /* réponse sans JSON */ }
      return setErr(m)
    }
    setResult(data)
    setUsed((u) => u + 1)
    setTimeout(() => resRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
  }

  const addAll = () => {
    result.product_ids.map(byId).filter(Boolean).forEach((p) => addToCart(p, defaultSize(p, defaultColor(p)), 1, true, defaultColor(p)))
    toast('Le look est dans ton sac')
    setTimeout(() => setCartOpen(true), 400)
  }

  if (settings && !settings.tryon_enabled && !isAdmin) {
    return <main className="page"><div className="page-head"><h1>Cabine d’essayage</h1></div><div className="empty">La cabine d’essayage ouvre bientôt. En attendant, découvre les <Link to="/looks">looks</Link>.</div></main>
  }

  return (
    <main className="page cabine">
      <div className="page-head">
        <div>
          <h1>Cabine d’essayage</h1>
          <p className="mute">Choisis des articles ou décris ton style : l’IA te montre le résultat porté.</p>
        </div>
        <span className="quota">{isAdmin ? 'Admin · essais illimités' : `${left} essai${left > 1 ? 's' : ''} restant${left > 1 ? 's' : ''} aujourd’hui`}</span>
      </div>
      {isAdmin && settings && !settings.tryon_enabled && <div className="alert err banner">Cabine fermée aux clients. Toi seul peux la tester. Ouvre-la dans Admin → Réglages.</div>}

      <div className="cab-grid">
        <section className="box cab-who">
          <h3>1. Qui essaie ?</h3>
          <div className="chips">
            <button className={'chip' + (who.kind === 'mannequin' ? ' on' : '')} onClick={() => setWho({ ...who, kind: 'mannequin' })}>Un mannequin</button>
            <button className={'chip' + (who.kind === 'photo' ? ' on' : '')} onClick={() => setWho({ ...who, kind: 'photo' })}>Ma photo</button>
          </div>
          {who.kind === 'mannequin' ? (
            <div className="cab-models">
              {looks.map((l) => (
                <button key={l.id} className={'cab-model' + (who.look === l.id ? ' on' : '')} style={{ backgroundImage: `url(${img(l.image_url)})` }}
                  onClick={() => setWho({ ...who, look: l.id })} aria-label={`Mannequin ${l.name}`} />
              ))}
            </div>
          ) : (
            <div className="cab-photo">
              {who.photo ? <img src={who.photo} alt="Ta photo" /> : <div className="cab-ph">Photo en pied, de face, bien éclairée</div>}
              <label className="btn ghost file">{who.photo ? 'Changer de photo' : 'Choisir ma photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onPhoto(e.target.files[0])} /></label>
              <label className="check small"><input type="checkbox" checked={who.consent} onChange={(e) => setWho({ ...who, consent: e.target.checked })} /> C’est bien moi sur la photo (ou j’ai l’accord de la personne)</label>
              <p className="tiny left">🔒 Ta photo n’est jamais enregistrée : elle sert uniquement à créer ton essayage, puis elle est oubliée. L’image créée n’est pas conservée non plus.</p>
            </div>
          )}
        </section>

        <section className="box cab-what">
          <div className="tabs">
            <button className={tab === 'essai' ? 'on' : ''} onClick={() => setTab('essai')}>2. Choisir mes articles</button>
            <button className={tab === 'styliste' ? 'on' : ''} onClick={() => setTab('styliste')}>2. Décrire mon style</button>
          </div>

          {tab === 'essai' ? (
            <>
              {picked.length > 0 && (
                <div className="cab-tray">
                  {picked.map(byId).filter(Boolean).map((p) => (
                    <button key={p.id} className="cab-chip" onClick={() => toggle(p.id)} aria-label={`Retirer ${p.name}`}>
                      <i style={{ backgroundImage: `url(${img(mainImage(p, defaultColor(p)))})` }} />{p.name} ✕
                    </button>
                  ))}
                </div>
              )}
              <div className="chips">{cats.map((c) => <button key={c} className={'chip small' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}</div>
              <div className="cab-items">
                {shown.map((p) => (
                  <button key={p.id} className={'cab-item' + (picked.includes(p.id) ? ' on' : '')} onClick={() => toggle(p.id)}>
                    <span className="thumb" style={{ backgroundImage: `url(${img(mainImage(p, defaultColor(p)))})` }}>{picked.includes(p.id) && <i>✓</i>}</span>
                    <small>{p.name}</small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="form">
              <label>Décris le look que tu aimerais porter
                <textarea rows={4} maxLength={500} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="ex. Une tenue pour un mariage, élégante mais confortable, plutôt dans les tons beige" />
              </label>
              <div className="chips">{IDEAS.map((t) => <button key={t} className="chip small" onClick={() => setPrompt(t)}>{t}</button>)}</div>
              <p className="tiny left">Le styliste IA choisit uniquement parmi les articles disponibles de la boutique.</p>
            </div>
          )}

          {err && <div className="alert err">{err}</div>}
          <button className="btn cab-go" disabled={!ready || busy} onClick={go}>
            {busy ? WAIT[step] : left <= 0 ? 'Plus d’essais aujourd’hui' : tab === 'essai' ? `Essayer ${picked.length || ''} article${picked.length > 1 ? 's' : ''}` : 'Créer mon look'}
          </button>
          {busy && <p className="tiny">Ça prend en général 15 à 40 secondes.</p>}
        </section>
      </div>

      {result && (
        <section className="cab-result" ref={resRef}>
          <div className="cab-img"><img src={result.image} alt="Ton essayage" /><span className="ai-tag">Image créée par IA · aperçu indicatif</span></div>
          <div className="cab-side">
            <h2>{result.titre || 'Ton essayage'}</h2>
            {result.explication && <p className="desc">{result.explication}</p>}
            {result.product_ids.map(byId).filter(Boolean).map((p) => (
              <Link key={p.id} to={`/produit/${p.id}`} className="bl">
                <div className="thumb" style={{ backgroundImage: `url(${img(mainImage(p, defaultColor(p)))})` }} />
                <div>{p.name}<small>{p.category}</small></div>
                <b>{fcfa(p.price)}</b>
              </Link>
            ))}
            <div className="sub">Total du look <b>{fcfa(result.product_ids.map(byId).filter(Boolean).reduce((a, p) => a + p.price, 0))}</b></div>
            <button className="btn" onClick={addAll}>Ajouter tout le look au sac →</button>
            <a className="btn ghost" href={result.image} download="mon-essayage-sora.png">Télécharger l’image</a>
            <button className="btn ghost" onClick={go} disabled={!ready || busy}>Réessayer</button>
          </div>
        </section>
      )}
    </main>
  )
}
