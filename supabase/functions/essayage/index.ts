// deno-lint-ignore-file no-explicit-any
// Cabine d'essayage IA (Kling si KLING_API_KEY est défini, sinon Google Gemini)
// - mode « essai »    : le client choisit des articles + un mannequin (ou sa photo)
// - mode « styliste » : le client décrit un style, l'IA choisit les articles dans le catalogue
// La photo du client n'est JAMAIS enregistrée : elle sert uniquement à cette génération.
import { createClient } from 'npm:@supabase/supabase-js@2'

// base64 sans dépendance externe
function encodeBase64(bytes: Uint8Array) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models'
const SITE = (Deno.env.get('SITE_URL') || 'https://seybacamara936-ctrl.github.io/boutique-sora/').replace(/\/?$/, '/')
const abs = (u: string) => (/^https?:/.test(u) ? u : SITE + u.replace(/^\//, ''))

async function toPart(url: string) {
  const r = await fetch(abs(url))
  if (!r.ok) throw new Error('Image introuvable : ' + url)
  const mime = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
  return { inline_data: { mime_type: mime, data: encodeBase64(new Uint8Array(await r.arrayBuffer())) } }
}

// Essaie chaque modèle dans l'ordre : si Google répond « modèle introuvable », on passe au suivant.
async function gemini(models: string[], key: string, parts: unknown[], config: Record<string, unknown>) {
  let last = 'Erreur Gemini'
  for (const model of [...new Set(models.filter(Boolean))]) {
    const r = await fetch(`${GEMINI}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: config }),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok) return d
    last = d?.error?.message || `Erreur Gemini ${r.status}`
    const notFound = r.status === 404 || /not found|not supported|unknown model/i.test(last)
    console.error(`Gemini ${model}: ${r.status} ${last}`)
    if (!notFound) break
  }
  throw new Error(last)
}

// ---------- Kling (API Image 3.0 Omni) ----------
const KLING = 'https://api-singapore.klingai.com'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function kling(key: string, prompt: string, images: { mime: string; data: string }[]) {
  const h = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const r = await fetch(`${KLING}/image-generation/kling-3.0-omni`, {
    method: 'POST', headers: h,
    body: JSON.stringify({
      contents: [
        { type: 'prompt', text: prompt },
        ...images.map((im, i) => ({ type: 'refer_image', id: `ref_${i + 1}`, url: im.data })),
      ],
      settings: { result_type: 'single', n: 1, resolution: '1k', aspect_ratio: '3:4' },
      options: { watermark_info: { enabled: false } },
    }),
  })
  const c = await r.json().catch(() => ({}))
  if (!r.ok || c.code !== 0 || !c.data?.id) {
    console.error('Kling create', r.status, JSON.stringify(c).slice(0, 500))
    throw new Error(klingErr(c?.message || `Erreur Kling ${r.status}`))
  }
  const id = c.data.id
  for (let i = 0; i < 55; i++) {           // ~2 min max
    await sleep(i < 5 ? 3000 : 2000)
    const q = await fetch(`${KLING}/tasks?task_ids=${id}`, { headers: h })
    const d = await q.json().catch(() => ({}))
    const t = d?.data?.[0]
    if (!t) continue
    if (t.status === 'failed') {
      console.error('Kling failed', t.message)
      throw new Error(klingErr(t.message || 'Génération refusée'))
    }
    if (t.status === 'succeeded') {
      const url = (t.outputs || []).find((o: any) => o.type === 'image')?.url
      if (!url) throw new Error('L’IA n’a pas renvoyé d’image.')
      const img = await fetch(url)
      if (!img.ok) return url                 // au pire, on renvoie le lien (valable 30 jours)
      const mime = img.headers.get('content-type')?.split(';')[0] || 'image/png'
      return `data:${mime};base64,${encodeBase64(new Uint8Array(await img.arrayBuffer()))}`
    }
  }
  throw new Error('La génération prend trop de temps. Réessaie dans un instant.')
}
function klingErr(m: string) {
  if (/balance|insufficient|resource|package|quota|arrear/i.test(m)) return 'Crédits API Kling épuisés : recharge ton pack API Kling.'
  if (/risk|sensitive|content/i.test(m)) return 'Cette photo a été refusée par le filtre de sécurité. Essaie une autre photo.'
  if (/auth|token|key|401/i.test(m)) return 'Clé API Kling invalide.'
  return m
}

// ---------- Styliste sans IA texte (quand seule la clé Kling est là) ----------
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function stylisteLocal(prompt: string, catalog: any[]) {
  const p = norm(prompt)
  const words = p.split(/[^a-z0-9]+/).filter((w) => w.length > 2)
  const budgetM = p.replace(/\s/g, '').match(/(\d{4,7})(f|fcfa|cfa)?/)
  let budget = budgetM ? Number(budgetM[1]) : Infinity
  const syn: Record<string, string[]> = {
    chic: ['chemise', 'veste', 'blazer', 'robe', 'mocassin', 'pantalon', 'sac', 'montre', 'chaine'],
    mariage: ['chemise', 'veste', 'blazer', 'robe', 'mocassin', 'pantalon', 'sac'],
    soiree: ['veste', 'chemise', 'robe', 'noir', 'chaine', 'sac'],
    decontracte: ['jean', 'tee', 't-shirt', 'sneakers', 'basket', 'casquette', 'bob', 'sweat'],
    sport: ['sneakers', 'basket', 'jogging', 'casquette', 'sweat', 'tee'],
    ete: ['lunettes', 'bob', 'short', 'tee', 'lin', 'casquette'],
    plage: ['lunettes', 'bob', 'short', 'lin'],
    hiver: ['bonnet', 'sweat', 'veste', 'pull'],
    bureau: ['chemise', 'pantalon', 'mocassin', 'veste', 'sac'],
    streetwear: ['sweat', 'jean', 'sneakers', 'casquette', 'chaine', 'bob'],
  }
  const terms = new Set(words)
  for (const w of words) for (const [k, v] of Object.entries(syn)) if (w.startsWith(k.slice(0, 5))) v.forEach((x) => terms.add(x))
  const score = (x: any) => {
    const t = norm(`${x.name} ${x.description || ''} ${(x.product_variants || []).map((v: any) => v.color).join(' ')}`)
    let s = 0
    terms.forEach((w) => { if (t.includes(w)) s += 2 })
    return s + Math.random()
  }
  const out: any[] = []
  for (const cat of ['Haut', 'Bas', 'Chaussures', 'Accessoire']) {
    const best = catalog.filter((x) => x.category === cat && x.price <= budget).sort((a, b) => score(b) - score(a))[0]
    if (best) { out.push(best); budget -= best.price }
  }
  const total = out.reduce((a, x) => a + x.price, 0)
  return {
    ids: out.map((x) => x.id),
    titre: 'Ton look sur mesure',
    explication: `J’ai choisi ${out.map((x) => x.name.toLowerCase()).join(', ')} pour répondre à « ${prompt.slice(0, 80)} ». Total : ${total.toLocaleString('fr-FR')} FCFA.`,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  let tryId: number | null = null
  try {
    const KLING_KEY = Deno.env.get('KLING_API_KEY')
    const KEY = Deno.env.get('GEMINI_API_KEY') || ''
    const useKling = !!KLING_KEY && Deno.env.get('TRYON_PROVIDER') !== 'gemini'
    if (!KLING_KEY && !KEY) return json({ error: 'La cabine d’essayage n’est pas encore configurée.' }, 503)
    const IMG_MODEL = [Deno.env.get('GEMINI_IMAGE_MODEL') || '', 'gemini-3.1-flash-image', 'gemini-2.5-flash-image']
    const TXT_MODEL = [Deno.env.get('GEMINI_TEXT_MODEL') || '', 'gemini-flash-latest', 'gemini-2.5-flash']

    // 1. Qui demande ?
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: { user } } = await db.auth.getUser(jwt)
    if (!user) return json({ error: 'Connexion requise' }, 401)
    const { data: prof } = await db.from('profiles').select('role').eq('id', user.id).single()
    const admin = prof?.role === 'admin'

    // 2. Cabine ouverte ? limite du jour ?
    const { data: st } = await db.from('shop_settings').select('tryon_enabled, tryon_daily_limit').eq('id', 1).single()
    if (!st?.tryon_enabled && !admin) return json({ error: 'La cabine d’essayage est fermée pour le moment.' }, 403)
    const since = new Date(); since.setUTCHours(0, 0, 0, 0)
    const { count } = await db.from('tryons').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).gte('created_at', since.toISOString()).neq('status', 'erreur')
    const limit = st?.tryon_daily_limit ?? 5
    if (!admin && (count ?? 0) >= limit) return json({ error: `Tu as utilisé tes ${limit} essayages du jour. Reviens demain !` }, 429)

    // 3. Demande
    const b = await req.json()
    const mode = b.mode === 'styliste' ? 'styliste' : 'essai'
    const source = b.photo ? 'photo' : 'mannequin'
    const prompt = String(b.prompt || '').trim().slice(0, 500)
    if (source === 'photo' && !b.consent) return json({ error: 'Confirme que c’est ta photo pour continuer.' }, 400)
    if (source === 'photo' && String(b.photo).length > 3_000_000) return json({ error: 'Photo trop lourde.' }, 400)
    if (mode === 'styliste' && prompt.length < 3) return json({ error: 'Décris le style que tu veux.' }, 400)

    const { data: catalog } = await db.from('products')
      .select('id, name, category, price, description, stock, image_url, product_variants(color, stock), product_images(url, color, position)')
      .eq('active', true).gt('stock', 0)
    const byId = new Map<number, any>((catalog || []).map((p: any) => [p.id, p]))

    // 4. Styliste : l'IA choisit dans le catalogue
    let ids: number[] = (Array.isArray(b.product_ids) ? b.product_ids : []).map(Number).filter((i: number) => byId.has(i)).slice(0, 5)
    let titre = '', explication = ''
    const { data: row } = await db.from('tryons').insert({ user_id: user.id, mode, source, prompt: prompt || null, product_ids: ids }).select('id').single()
    tryId = row?.id ?? null

    if (mode === 'styliste' && useKling) {
      const r = stylisteLocal(prompt, catalog || [])
      ids = r.ids; titre = r.titre; explication = r.explication
      if (!ids.length) throw new Error('Aucun article ne correspond à ce budget. Essaie un budget plus large.')
    } else if (mode === 'styliste') {
      const list = (catalog || []).map((p: any) => ({
        id: p.id, nom: p.name, categorie: p.category, prix: p.price,
        couleurs: [...new Set((p.product_variants || []).filter((v: any) => v.stock > 0).map((v: any) => v.color).filter(Boolean))],
        description: p.description,
      }))
      const d = await gemini(TXT_MODEL, KEY, [{
        text: `Tu es le styliste de la boutique de mode SORA Collection à Bamako. Voici le catalogue disponible (JSON) :\n${JSON.stringify(list)}\n\n` +
          `Le client demande : « ${prompt} »\n\nCompose UNE tenue cohérente avec 2 à 4 articles du catalogue uniquement (au plus un haut, un bas, une paire de chaussures et un accessoire). ` +
          `Respecte le budget s'il en donne un. Réponds en JSON : {"product_ids": [nombres], "titre": "nom court du look", "explication": "1 à 2 phrases en français, tutoiement"}.`,
      }], { responseMimeType: 'application/json', temperature: 0.7 })
      const txt = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '{}'
      const out = JSON.parse(txt)
      ids = (out.product_ids || []).map(Number).filter((i: number) => byId.has(i)).slice(0, 4)
      titre = String(out.titre || '').slice(0, 60)
      explication = String(out.explication || '').slice(0, 300)
      if (!ids.length) throw new Error('Le styliste n’a pas trouvé d’articles pour cette demande. Essaie une autre description.')
    }
    if (!ids.length) throw new Error('Choisis au moins un article.')

    // 5. Images : la personne + les articles
    let person
    if (source === 'photo') {
      const m = String(b.photo).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/)
      if (!m) throw new Error('Format de photo non reconnu.')
      person = { inline_data: { mime_type: m[1], data: m[2] } }
    } else {
      const { data: look } = await db.from('looks').select('image_url').eq('id', Number(b.look_id)).eq('active', true).maybeSingle()
      if (!look) throw new Error('Mannequin introuvable.')
      person = await toPart(look.image_url)
    }
    const items = ids.map((i) => byId.get(i)!)
    const itemParts = await Promise.all(items.map((p) => {
      const imgs = [...(p.product_images || [])].sort((a: any, c: any) => a.position - c.position)
      return toPart(imgs[0]?.url || p.image_url)
    }))

    let image: string
    if (useKling) {
      const refs = [person, ...itemParts].map((p: any) => ({ mime: p.inline_data.mime_type, data: p.inline_data.data }))
      const desc = items.map((p, k) => `@ref_${k + 2} : ${p.name} (${p.category})`).join('\n')
      image = await kling(KLING_KEY!,
        `Photo de mode réaliste, en pied (de la tête aux pieds), de la personne de @ref_1. ` +
        `Garde exactement son visage, sa couleur de peau, sa coiffure et sa morphologie, dans une pose naturelle. ` +
        `Elle porte exactement ces articles, avec leur couleur, leur matière et leur forme fidèles :\n${desc}\n` +
        `Les lunettes sur le visage, les sacs à la main ou à l'épaule, les chapeaux sur la tête. ` +
        `Les vêtements non fournis restent sobres et neutres. Fond de studio uni beige clair, lumière douce. Aucun texte ni logo.`,
        refs)
    } else {
    const desc = items.map((p, k) => `Image ${k + 2} : ${p.name} (${p.category})`).join('\n')
    const d = await gemini(IMG_MODEL, KEY, [
      {
        text: `Image 1 montre une personne. Les images suivantes montrent des articles de mode :\n${desc}\n\n` +
          `Génère une photo de mode réaliste, en pied (de la tête aux pieds), de LA MÊME personne que l'image 1 : ` +
          `garde exactement son visage, sa couleur de peau, sa coiffure, sa morphologie et une pose naturelle. ` +
          `Elle porte exactement ces articles, en respectant fidèlement leur couleur, leur matière et leur forme ` +
          `(les lunettes sur le visage, les sacs portés à la main ou à l'épaule, les chapeaux sur la tête). ` +
          `Les vêtements non fournis restent sobres et neutres. Fond de studio uni beige clair (#EEEDE8), lumière douce. ` +
          `Format vertical. N'ajoute aucun texte ni logo.`,
      },
      person,
      ...itemParts,
    ], { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:4' } })

    const parts = d?.candidates?.[0]?.content?.parts || []
    const pic = parts.find((p: Record<string, unknown>) => p.inlineData || p.inline_data)
    const data = pic?.inlineData || pic?.inline_data
    if (!data) throw new Error('L’IA n’a pas pu générer cette image. Essaie avec d’autres articles ou une autre photo.')
    image = `data:${data.mimeType || data.mime_type || 'image/png'};base64,${data.data}`
    }

    await db.from('tryons').update({ status: 'ok', product_ids: ids }).eq('id', tryId)
    return json({
      image,
      product_ids: ids, titre, explication,
      remaining: admin ? null : Math.max(0, limit - (count ?? 0) - 1),
    })
  } catch (e) {
    if (tryId) await db.from('tryons').update({ status: 'erreur', error: String(e).slice(0, 300) }).eq('id', tryId)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
