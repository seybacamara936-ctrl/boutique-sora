import { useEffect, useRef, useState } from 'react'
import { supabase, fcfa, img } from '../lib/supabase'
import { useShop } from '../context/ShopContext'
import { CONFIG } from '../lib/config'
import SizePicker, { ColorPicker } from '../components/SizePicker'
import { colorsOf, sizesFor, defaultColor, defaultSize, mainImage } from '../lib/variants'

export default function Looks() {
  const [looks, setLooks] = useState([])
  const [cur, setCur] = useState(0)
  const [detail, setDetail] = useState(false)
  const [openItem, setOpenItem] = useState(-1)
  const [sizes, setSizes] = useState({})
  const { addToCart, toast, setCartOpen, favs, toggleFav } = useShop()

  const stage = useRef(null), cursor = useRef(null), figs = useRef([])
  const st = useRef({ pos: 0, target: 0, down: false, sx: 0, s0: 0, moved: 0 })

  useEffect(() => {
    supabase.from('looks')
      .select('id,name,image_url,position,look_items(pin_x,pin_y,position,product:products(*, product_variants(*), product_images(*)))')
      .eq('active', true).order('position')
      .then(({ data }) => setLooks((data || []).map((l) => ({
        ...l, items: l.look_items.filter((x) => x.product?.active).sort((a, b) => a.position - b.position),
      }))))
  }, [])

  // Animation du carrousel : le look du centre est net, les autres flous
  useEffect(() => {
    let raf
    const spacing = () => Math.max(140, (stage.current?.clientWidth || 1000) * 0.2)
    const loop = () => {
      const s = st.current
      s.pos += (s.target - s.pos) * 0.14
      if (Math.abs(s.target - s.pos) < 0.001) s.pos = s.target
      const sp = spacing()
      figs.current.forEach((el, i) => {
        if (!el) return
        const d = i - s.pos, a = Math.abs(d)
        el.style.transform = `translateX(calc(-50% + ${d * sp}px)) scale(${1 - Math.min(a, 3) * 0.07})`
        el.style.filter = `blur(${Math.min(a * 3.2, 9).toFixed(1)}px)`
        el.style.opacity = Math.max(0, 1 - a * 0.18).toFixed(2)
        el.style.zIndex = 10 - Math.round(a)
      })
      const c = Math.round(s.pos)
      setCur((p) => (p === c ? p : c))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [looks.length])

  useEffect(() => { setOpenItem(-1) }, [cur])

  const go = (i) => { st.current.target = Math.max(0, Math.min(looks.length - 1, i)) }
  useEffect(() => {
    const k = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      if (e.key === 'Escape') setDetail(false)
      if (detail) return
      if (e.key === 'ArrowRight') go(Math.round(st.current.target) + 1)
      if (e.key === 'ArrowLeft') go(Math.round(st.current.target) - 1)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })

  const onMove = (e) => {
    const r = stage.current.getBoundingClientRect()
    if (cursor.current) { cursor.current.style.left = e.clientX - r.left + 'px'; cursor.current.style.top = e.clientY - r.top + 'px' }
    const s = st.current
    if (s.down && !detail) {
      const dx = e.clientX - s.sx
      s.moved = Math.max(s.moved, Math.abs(dx))
      s.target = Math.max(-0.4, Math.min(looks.length - 0.6, s.s0 - dx / Math.max(140, r.width * 0.2)))
    }
  }
  const onDown = (e) => {
    if (detail) return
    Object.assign(st.current, { down: true, moved: 0, sx: e.clientX, s0: st.current.target })
    stage.current.classList.add('dragging')
    stage.current.setPointerCapture(e.pointerId)
  }
  const onUp = (e) => {
    const s = st.current
    if (!s.down) return
    s.down = false
    stage.current.classList.remove('dragging')
    go(Math.round(s.target))
    if (s.moved < 6) {
      const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains('fig'))
      if (el) { const i = +el.dataset.i; i === cur ? setDetail(true) : go(i) }
    }
  }

  const look = looks[cur]
  if (!looks.length) return <div className="center-load">Chargement des looks…</div>
  const colorOf = (p) => sizes['c' + p.id] ?? defaultColor(p)
  const sizeOf = (p) => sizes[p.id] ?? defaultSize(p, colorOf(p))
  const sum = look.items.reduce((a, x) => a + x.product.price, 0)
  const addAll = () => {
    look.items.filter((x) => x.product.stock > 0).forEach((x) => addToCart(x.product, sizeOf(x.product), 1, true, colorOf(x.product)))
    toast('Look complet ajouté au sac')
    setTimeout(() => setCartOpen(true), 400)
  }

  return (
    <main className="looks">
      <section className="stage" ref={stage} onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} aria-label="Carrousel des looks">
        <div className={'intro' + (detail ? ' hide' : '')}>
          <h1>Essaie le look.</h1>
          <p>Fais glisser les silhouettes. Clique sur celle du centre pour voir chaque pièce.</p>
        </div>
        <div className="floor" />
        <div className={'track' + (detail ? ' hide' : '')}>
          {looks.map((l, i) => (
            <div className="fig" data-i={i} key={l.id} ref={(el) => (figs.current[i] = el)}>
              <img src={img(l.image_url)} alt={`Look ${i + 1} : ${l.name}`} draggable="false" />
            </div>
          ))}
        </div>
        {!detail && <div className="cursor" ref={cursor}>GLISSER</div>}
        <div className={'dots' + (detail ? ' hide' : '')}>
          {looks.map((l, i) => (
            <button key={l.id} className={i === cur ? 'on' : ''} onClick={() => go(i)} onPointerDown={(e) => e.stopPropagation()}>
              {String(i + 1).padStart(2, '0')} {l.name}
            </button>
          ))}
          <div className="arrows" onPointerDown={(e) => e.stopPropagation()}>
            <button onClick={() => go(cur - 1)} aria-label="Look précédent">←</button>
            <button onClick={() => go(cur + 1)} aria-label="Look suivant">→</button>
          </div>
        </div>

        <div className={'detail' + (detail ? ' on' : '')} onPointerDown={(e) => e.stopPropagation()}>
          <div className="dhead"><small>LOOK {String(cur + 1).padStart(2, '0')}</small><h2>{look.name}</h2></div>
          <button className="close" onClick={() => setDetail(false)} aria-label="Fermer le look">✕</button>
          {detail && (
            <div className="dfig">
              <img src={img(look.image_url)} alt={look.name} />
              {look.items.map((x, j) => (
                <button key={x.product.id} className={'pin' + (openItem === j ? ' on' : '')} style={{ left: x.pin_x + '%', top: x.pin_y + '%' }} onClick={() => setOpenItem(j)}>
                  <b>{j + 1}</b><span>{x.product.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className="hint">TOUCHE UN POINT POUR VOIR LA PIÈCE</div>
        </div>
      </section>

      <aside className="panel">
        <h3>Dans ce look</h3>
        <div className="items">
          {look.items.map(({ product: p }, j) => (
            <div key={p.id} className={'item' + (openItem === j ? ' open hl' : '')}>
              <div className="thumb" style={{ backgroundImage: `url(${img(mainImage(p, colorOf(p)))})` }}><i>{j + 1}</i></div>
              <div className="meta">
                <small>{CONFIG.brand} · {p.category.toUpperCase()}</small>
                <div>{p.name}</div>
                <em>{fcfa(p.price)}{p.stock < 1 && ' · épuisé'}</em>
              </div>
              <div className="item-act">
                <button className={'heart' + (favs.has(p.id) ? ' on' : '')} onClick={() => toggleFav(p.id)} aria-label="Favori">♥</button>
                <button className="plus" onClick={() => setOpenItem(openItem === j ? -1 : j)} aria-label="Choisir la taille">+</button>
              </div>
              {openItem === j && (
                <div className="sizes">
                  <p>Choisis ta taille</p>
                  <ColorPicker colors={colorsOf(p)} value={colorOf(p)} onChange={(c) => setSizes({ ...sizes, ['c' + p.id]: c, [p.id]: defaultSize(p, c) })} />
                  <SizePicker sizes={sizesFor(p, colorOf(p))} value={sizeOf(p)} onChange={(s) => setSizes({ ...sizes, [p.id]: s })} />
                  <button className="btn" disabled={p.stock < 1} onClick={() => { addToCart(p, sizeOf(p), 1, false, colorOf(p)); setOpenItem(-1) }}>
                    {p.stock < 1 ? 'Épuisé' : 'Ajouter au sac'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="total">
          <div className="trow">
            <div>Compléter le look<small>-{CONFIG.lookDiscount * 100} % sur les pièces du look</small></div>
            <div className="right"><s>{fcfa(sum)}</s><strong>{fcfa(Math.round((sum * (1 - CONFIG.lookDiscount)) / 500) * 500)}</strong></div>
          </div>
          <button className="btn" onClick={addAll}>Ajouter tout le look au sac <span>→</span></button>
          <p className="tiny">La remise du look est appliquée à la confirmation sur WhatsApp.</p>
        </div>
      </aside>
    </main>
  )
}
