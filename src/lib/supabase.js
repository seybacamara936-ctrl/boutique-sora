import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_KEY } from './config'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

// Prix en FCFA : 12500 -> "12 500 FCFA"
export const fcfa = (n) =>
  (n || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA'

// Image : chemin local (images/p1.jpg) ou lien complet (photo envoyée par l'admin)
export const img = (u) => (!u ? '' : /^https?:/.test(u) ? u : import.meta.env.BASE_URL + u)

// Message d'erreur lisible
export const errMsg = (e) => {
  const m = e?.message || String(e)
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.'
  if (/Email not confirmed/i.test(m)) return "Confirme d'abord ton e-mail (regarde ta boîte de réception)."
  if (/already registered/i.test(m)) return 'Cet e-mail a déjà un compte. Connecte-toi.'
  if (/Password should be/i.test(m)) return 'Le mot de passe doit faire au moins 6 caractères.'
  if (/rate limit/i.test(m)) return 'Trop de tentatives. Réessaie dans quelques minutes.'
  return m
}

// Envoie une photo dans le stockage « produits » et renvoie son lien public
export async function uploadPhoto(file) {
  if (!file) throw new Error('Aucun fichier')
  if (file.size > 6e6) throw new Error('Photo trop lourde (6 Mo max)')
  const path = `${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
  const { error } = await supabase.storage.from('produits').upload(path, file, { contentType: file.type })
  if (error) throw error
  return supabase.storage.from('produits').getPublicUrl(path).data.publicUrl
}
