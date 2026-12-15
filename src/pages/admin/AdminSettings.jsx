import { useEffect, useState } from 'react'
import { supabase, fcfa, errMsg, img, uploadPhoto } from '../../lib/supabase'
import { useShop } from '../../context/ShopContext'

// Zones de livraison, codes promo et paiement en ligne
export default function AdminSettings() {
  const { toast } = useShop()
  const [zones, setZones] = useState([])
  const [promos, setPromos] = useState([])
  const [online, setOnline] = useState(false)
  const [home, setHome] = useState(null)
  const [tries, setTries] = useState(null)
  const [presets, setPresets] = useState([])
  const [z, setZ] = useState({ name: '', fee: '' })
  const [p, setP] = useState({ code: '', percent: 10, max_uses: '', expires_at: '' })

  const load = () => {
    supabase.from('delivery_zones').select('*').order('position').then(({ data }) => setZones(data || []))
    supabase.from('promo_codes').select('*').order('created_at', { ascending: false }).then(({ data }) => setPromos(data || []))
    supabase.from('shop_settings').select('*').maybeSingle().then(({ data }) => { setOnline(!!data?.online_payment); setHome(data) })
    supabase.from('cabine_looks').select('id,titre,image_url,active').order('position').then(({ data }) => setPresets(data || []))
    const d30 = new Date(Date.now() - 30 * 864e5).toISOString(), d0 = new Date(); d0.setUTCHours(0, 0, 0, 0)
    supabase.from('tryons').select('status, created_at').gte('created_at', d30).then(({ data }) => setTries({
      today: (data || []).filter((t) => t.status === 'ok' && new Date(t.created_at) >= d0).length,
      month: (data || []).filter((t) => t.status === 'ok').length,
      errors: (data || []).filter((t) => t.status === 'erreur').length,
    }))
  }
  useEffect(() => { load() }, [])

  const run = async (q, ok) => { const { error } = await q; if (error) return toast(errMsg(error)); if (ok) toast(ok); load() }

  const addZone = (e) => {
    e.preventDefault()
    if (!z.name.trim()) return
    run(supabase.from('delivery_zones').insert({ name: z.name.trim(), fee: +z.fee || 0, position: zones.length + 1 }), 'Zone ajoutée')
    setZ({ name: '', fee: '' })
  }
  const addPromo = (e) => {
    e.preventDefault()
    const code = p.code.trim().toUpperCase().replace(/\s/g, '')
    if (code.length < 3) return toast('Le code doit faire au moins 3 caractères')
    run(supabase.from('promo_codes').insert({
      code, percent: +p.percent, max_uses: p.max_uses ? +p.max_uses : null,
      expires_at: p.expires_at ? new Date(p.expires_at + 'T23:59:59').toISOString() : null,
    }), `Code ${code} créé`)
    setP({ code: '', percent: 10, max_uses: '', expires_at: '' })
  }

  return (
    <div className="settings">
      {home && (
        <form className="box form" onSubmit={(e) => { e.preventDefault(); run(supabase.from('shop_settings').update({
          banner_title: home.banner_title, banner_text: home.banner_text, banner_cta: home.banner_cta,
          banner_link: home.banner_link, banner_image: home.banner_image || null, announcement: home.announcement }).eq('id', 1), 'Page d’accueil mise à jour') }}>
          <h3>Page d’accueil</h3>
          <label>Bandeau d’annonce (tout en haut)<input value={home.announcement} onChange={(e) => setHome({ ...home, announcement: e.target.value })} placeholder="ex. -20 % sur les hoodies jusqu’à dimanche" /></label>
          <label>Grand titre<input value={home.banner_title} onChange={(e) => setHome({ ...home, banner_title: e.target.value })} required /></label>
          <label>Texte<textarea rows={2} value={home.banner_text} onChange={(e) => setHome({ ...home, banner_text: e.target.value })} /></label>
          <div className="two">
            <label>Texte du bouton<input value={home.banner_cta} onChange={(e) => setHome({ ...home, banner_cta: e.target.value })} /></label>
            <label>Lien du bouton<select value={home.banner_link} onChange={(e) => setHome({ ...home, banner_link: e.target.value })}>
              {[['/looks', 'Les looks'], ['/boutique', 'Toute la boutique'], ['/boutique?cat=Haut', 'Hauts'], ['/boutique?cat=Bas', 'Bas'], ['/boutique?cat=Chaussures', 'Chaussures']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
          </div>
          <div className="photo-edit">
            <div className="thumb big" style={{ backgroundImage: home.banner_image ? `url(${img(home.banner_image)})` : 'none' }}>{!home.banner_image && 'Mannequins'}</div>
            <div className="form">
              <label className="btn ghost file">Photo de bannière (facultatif)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                try { toast('Envoi…'); const u = await uploadPhoto(e.target.files[0]); setHome((h) => ({ ...h, banner_image: u })); toast('Photo prête, pense à enregistrer') } catch (er) { toast(errMsg(er)) }
              }} /></label>
              {home.banner_image && <button type="button" className="link" onClick={() => setHome({ ...home, banner_image: null })}>Revenir aux mannequins</button>}
            </div>
          </div>
          <p className="tiny left">Sans photo, la bannière affiche les mannequins des 3 premiers looks. Les « coups de cœur » se choisissent dans Produits → Modifier.</p>
          <button className="btn">Enregistrer la page d’accueil</button>
        </form>
      )}
      {home && (
        <section className="box">
          <h3>Cabine : looks prêts</h3>
          <p className="mute small">Ces looks s’affichent dans la cabine. Décoche un look pour le cacher (par exemple si un article n’est plus disponible).</p>
          <div className="cab-admin">
            {presets.map((l) => (
              <label key={l.id} className="check small">
                <input type="checkbox" checked={l.active} onChange={(e) => { setPresets(presets.map((x) => x.id === l.id ? { ...x, active: e.target.checked } : x)); run(supabase.from('cabine_looks').update({ active: e.target.checked }).eq('id', l.id), e.target.checked ? 'Look affiché' : 'Look masqué') }} />
                <span className="thumb" style={{ backgroundImage: `url(${img(l.image_url)})` }} />{l.titre}
              </label>
            ))}
          </div>
          <h3 style={{ marginTop: 18 }}>Essai sur mesure par IA</h3>
          <p className="mute small">Les clients essaient les articles de leur choix sur un mannequin ou sur leur photo. Il faut un fournisseur d’IA payant : une clé Kling API avec un solde (environ 17 FCFA par essai) ou Google Gemini. Toi, tu peux tester même quand l’essai est fermé.</p>
          <label className="check toggle">
            <input type="checkbox" checked={!!home.tryon_enabled} onChange={(e) => { setHome({ ...home, tryon_enabled: e.target.checked }); run(supabase.from('shop_settings').update({ tryon_enabled: e.target.checked }).eq('id', 1), e.target.checked ? 'Cabine ouverte aux clients' : 'Cabine fermée') }} />
            {home.tryon_enabled ? 'Ouverte aux clients' : 'Fermée aux clients'}
          </label>
          <label>Essais gratuits par client et par jour
            <input type="number" min="0" max="50" defaultValue={home.tryon_daily_limit} onBlur={(e) => run(supabase.from('shop_settings').update({ tryon_daily_limit: Math.max(0, Math.min(50, +e.target.value || 0)) }).eq('id', 1), 'Limite mise à jour')} />
          </label>
          {tries && <p className="tiny left">Essais réussis : {tries.today} aujourd’hui · {tries.month} sur 30 jours (≈ {fcfa(tries.month * 20)} de coût IA) · {tries.errors} échec{tries.errors > 1 ? 's' : ''}</p>}
        </section>
      )}

      <section className="box">
        <h3>Paiement en ligne (PayDunya)</h3>
        <p className="mute small">Ajoute l’option « Paiement en ligne » (Orange Money, Moov, carte) au moment de commander. Active-le seulement quand tes clés PayDunya sont enregistrées.</p>
        <label className="check toggle">
          <input type="checkbox" checked={online} onChange={(e) => run(supabase.from('shop_settings').update({ online_payment: e.target.checked }).eq('id', 1), e.target.checked ? 'Paiement en ligne activé' : 'Paiement en ligne désactivé')} />
          {online ? 'Activé' : 'Désactivé'}
        </label>
      </section>

      <section className="box">
        <h3>Zones de livraison</h3>
        <p className="mute small">Tarifs de départ à ajuster selon tes livreurs. Modifie un prix directement dans la case.</p>
        {zones.map((x) => (
          <div className={'zrow' + (x.active ? '' : ' off')} key={x.id}>
            <span>{x.name}</span>
            <input type="number" min="0" step="250" defaultValue={x.fee} aria-label={`Frais ${x.name}`}
              onBlur={(e) => +e.target.value !== x.fee && run(supabase.from('delivery_zones').update({ fee: +e.target.value || 0 }).eq('id', x.id), 'Tarif mis à jour')} />
            <button className="ghost small" onClick={() => run(supabase.from('delivery_zones').update({ active: !x.active }).eq('id', x.id))}>{x.active ? 'Masquer' : 'Afficher'}</button>
            <button className="ghost small danger" onClick={() => run(supabase.from('delivery_zones').delete().eq('id', x.id), 'Zone supprimée')}>✕</button>
          </div>
        ))}
        <form className="zrow add" onSubmit={addZone}>
          <input value={z.name} onChange={(e) => setZ({ ...z, name: e.target.value })} placeholder="Nouvelle zone (ex. Sébénikoro)" aria-label="Nom de la zone" />
          <input type="number" min="0" step="250" value={z.fee} onChange={(e) => setZ({ ...z, fee: e.target.value })} placeholder="Frais" aria-label="Frais" />
          <button className="btn">Ajouter</button>
        </form>
      </section>

      <section className="box">
        <h3>Codes promo</h3>
        {!promos.length && <p className="mute small">Aucun code pour l’instant.</p>}
        {promos.map((x) => {
          const expired = x.expires_at && new Date(x.expires_at) < new Date()
          const full = x.max_uses && x.used >= x.max_uses
          return (
            <div className={'zrow' + (x.active && !expired && !full ? '' : ' off')} key={x.code}>
              <span><b>{x.code}</b> · -{x.percent} %<small className="mute"> · utilisé {x.used}{x.max_uses ? `/${x.max_uses}` : ''} fois{x.expires_at ? ` · jusqu’au ${new Date(x.expires_at).toLocaleDateString('fr-FR')}` : ''}{expired ? ' · expiré' : ''}</small></span>
              <button className="ghost small" onClick={() => run(supabase.from('promo_codes').update({ active: !x.active }).eq('code', x.code))}>{x.active ? 'Désactiver' : 'Activer'}</button>
              <button className="ghost small danger" onClick={() => run(supabase.from('promo_codes').delete().eq('code', x.code), 'Code supprimé')}>✕</button>
            </div>
          )
        })}
        <form className="promoform" onSubmit={addPromo}>
          <label>Code<input value={p.code} onChange={(e) => setP({ ...p, code: e.target.value.toUpperCase() })} placeholder="TABASKI15" required /></label>
          <label>Réduction (%)<input type="number" min="1" max="90" value={p.percent} onChange={(e) => setP({ ...p, percent: e.target.value })} required /></label>
          <label>Utilisations max<input type="number" min="1" value={p.max_uses} onChange={(e) => setP({ ...p, max_uses: e.target.value })} placeholder="illimité" /></label>
          <label>Valable jusqu’au<input type="date" value={p.expires_at} onChange={(e) => setP({ ...p, expires_at: e.target.value })} /></label>
          <button className="btn">Créer le code</button>
        </form>
        <p className="tiny left">Exemple : un code à -{p.percent || 0} % sur un panier de 50 000 FCFA fait économiser {fcfa(Math.round(50000 * (+p.percent || 0) / 100))}.</p>
      </section>
    </div>
  )
}
