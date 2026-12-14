// Outils pour les variantes (couleur × taille) et les photos d'un produit.
// Un produit chargé avec « product_variants(*), product_images(*) ».

const ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const bySize = (a, b) => (isNaN(a) || isNaN(b) ? ORDER.indexOf(a) - ORDER.indexOf(b) : a - b)

export const PRODUCT_SELECT = '*, product_variants(*), product_images(*), reviews(rating)'

// Couleurs proposées (dans l'ordre), [] si le produit n'a pas de couleurs
export function colorsOf(p) {
  const seen = new Map()
  ;[...(p.product_variants || [])].sort((a, b) => a.position - b.position).forEach((v) => {
    if (v.color && !seen.has(v.color)) seen.set(v.color, { name: v.color, hex: v.color_hex || '#cccccc', stock: 0 })
    if (v.color) seen.get(v.color).stock += v.stock
  })
  return [...seen.values()]
}

// Tailles pour une couleur donnée, avec leur stock
export function sizesFor(p, color) {
  const vs = (p.product_variants || []).filter((v) => (v.color || null) === (color || null))
  if (!vs.length) return (p.sizes || []).map((s) => ({ size: s, stock: 0, id: null }))
  return vs.map((v) => ({ size: v.size, stock: v.stock, id: v.id })).sort((a, b) => bySize(a.size, b.size))
}

export const variantOf = (p, color, size) =>
  (p.product_variants || []).find((v) => (v.color || null) === (color || null) && (v.size || null) === (size || null))

// Couleur par défaut : la première qui a du stock
export const defaultColor = (p) => {
  const cs = colorsOf(p)
  return (cs.find((c) => c.stock > 0) || cs[0])?.name || null
}

// Taille par défaut : celle du milieu parmi celles en stock
export const defaultSize = (p, color) => {
  const s = sizesFor(p, color)
  const ok = s.filter((x) => x.stock > 0)
  const list = ok.length ? ok : s
  return list[Math.floor((list.length - 1) / 2)]?.size ?? null
}

// Photos pour une couleur (photos de la couleur d'abord, puis les photos générales)
export function imagesFor(p, color) {
  const imgs = [...(p.product_images || [])].sort((a, b) => a.position - b.position)
  const mine = color ? imgs.filter((i) => i.color === color) : []
  const general = imgs.filter((i) => !i.color)
  const list = [...mine, ...general].map((i) => i.url)
  if (!list.length && p.image_url) list.push(p.image_url)
  return [...new Set(list)]
}

export const mainImage = (p, color) => imagesFor(p, color)[0] || p.image_url

// Texte « Noir · taille M » (sans « taille » pour les articles en taille unique)
export const variantLabel = (color, size) => [color, size ? `taille ${size}` : 'taille unique'].filter(Boolean).join(' · ')
