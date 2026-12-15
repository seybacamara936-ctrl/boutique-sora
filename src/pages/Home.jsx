import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, img } from '../lib/supabase'
import ProductCard from '../components/ProductCard'
import { PRODUCT_SELECT } from '../lib/variants'
import { CATEGORIES } from '../lib/config'

// Page d'accueil : bannière (modifiable dans l'admin), vedettes, looks, nouveautés, catégories
export default function Home() {
  const [s, setS] = useState(null)
  const [featured, setFeatured] = useState([])
  const [latest, setLatest] = useState([])
  const [looks, setLooks] = useState([])
  const [cats, setCats] = useState([])

  useEffect(() => {
    supabase.from('shop_settings').select('*').maybeSingle().then(({ data }) => setS(data || {}))
    supabase.from('products').select(PRODUCT_SELECT).eq('active', true).eq('featured', true).order('created_at', { ascending: false }).limit(8)
      .then(({ data }) => setFeatured(data || []))
    supabase.from('products').select(PRODUCT_SELECT).eq('active', true).order('created_at', { ascending: false }).limit(8)
      .then(({ data }) => setLatest(data || []))
    // Une tuile par catégorie, cherchée dans tout le catalogue (pas seulement les 8 nouveautés)
    supabase.from('products').select('category,image_url').eq('active', true).order('created_at', { ascending: false })
      .then(({ data }) => {
        const seen = {}
        ;(data || []).forEach((p) => { if (p.category && !seen[p.category]) seen[p.category] = p.image_url })
        const rank = (c) => (CATEGORIES.includes(c) ? CATEGORIES.indexOf(c) : CATEGORIES.length)
        setCats(Object.entries(seen).sort((a, b) => rank(a[0]) - rank(b[0])))
      })
    supabase.from('looks').select('id,name,image_url').eq('active', true).order('position').limit(5)
      .then(({ data }) => setLooks(data || []))
  }, [])

  if (!s) return <div className="center-load">Chargement…</div>
  const link = (to) => (to?.startsWith('http') ? { href: to } : null)
  const Cta = ({ to, children, className }) =>
    link(to) ? <a className={className} href={to} target="_blank" rel="noopener noreferrer">{children}</a> : <Link className={className} to={to || '/boutique'}>{children}</Link>

  return (
    <main className="home">
      {s.announcement && <div className="announce">{s.announcement}</div>}

      <section className={'hero' + (s.banner_image ? ' photo' : '')} style={s.banner_image ? { backgroundImage: `url(${img(s.banner_image)})` } : undefined}>
        <div className="hero-text">
          <h1>{s.banner_title}</h1>
          <p>{s.banner_text}</p>
          <div className="hero-btns">
            <Cta className="btn" to={s.banner_link}>{s.banner_cta} →</Cta>
            <Link className="btn ghost" to="/boutique">Voir toute la boutique</Link>
          </div>
        </div>
        {!s.banner_image && looks.length > 0 && (
          <div className="hero-figs">
            {looks.slice(0, 3).map((l, i) => <img key={l.id} src={img(l.image_url)} alt={l.name} className={i === 1 ? 'mid' : ''} />)}
          </div>
        )}
      </section>

      <div className="home-in">
        {featured.length > 0 && (
          <section className="hsec">
            <div className="hhead"><h2>Nos coups de cœur</h2><Link to="/boutique">Tout voir →</Link></div>
            <div className="grid">{featured.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} />)}</div>
          </section>
        )}

        {looks.length > 0 && (
          <section className="hsec lookband">
            <div>
              <h2>Essaie le look.</h2>
              <p className="mute">Des tenues complètes, de la tête aux pieds. Ajoute tout le look au sac en un clic.</p>
              <Link className="btn" to="/looks">Voir les looks →</Link>
            </div>
            <div className="lookstrip">
              {looks.map((l) => (
                <Link to="/looks" key={l.id} className="lookthumb" style={{ backgroundImage: `url(${img(l.image_url)})` }}><span>{l.name}</span></Link>
              ))}
            </div>
          </section>
        )}

        <section className="hsec cabband">
          <div>
            <h2>Essaie avant d’acheter.</h2>
            <p>Des looks complets portés par nos mannequins, avec nos accessoires. Décris ton style, trouve ta tenue et ajoute-la au sac en un clic.</p>
          </div>
          <Link className="btn" to="/cabine">Ouvrir la cabine →</Link>
        </section>

        <section className="hsec">
          <div className="hhead"><h2>Nouveautés</h2><Link to="/boutique">Tout voir →</Link></div>
          <div className="grid">{latest.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        </section>

        {cats.length > 0 && (
          <section className="hsec">
            <h2>Par catégorie</h2>
            <div className="cats">
              {cats.map(([c, u]) => (
                <Link key={c} to={`/boutique?cat=${encodeURIComponent(c)}`} className="cat" style={{ backgroundImage: `url(${img(u)})` }}><span>{c}</span></Link>
              ))}
            </div>
          </section>
        )}

        <section className="trust">
          {[['🚚', 'Livraison à Bamako', 'Frais selon ton quartier, affichés avant de commander.'],
            ['💵', 'Paie comme tu veux', 'À la livraison, Orange Money ou Moov Money.'],
            ['💬', 'On répond sur WhatsApp', 'Une question sur une taille ? Écris-nous.'],
          ].map(([i, t, d]) => <div key={t}><span>{i}</span><b>{t}</b><p className="mute small">{d}</p></div>)}
        </section>
      </div>
    </main>
  )
}
