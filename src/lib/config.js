// ⚙️ Réglages de la boutique : change ici le nom, le numéro WhatsApp, etc.
export const CONFIG = {
  brand: 'SORA',
  sub: 'COLLECTION',
  whatsapp: '22394814335', // numéro qui reçoit les commandes (sans + ni espaces)
  lookDiscount: 0.1, // -10 % quand on ajoute tout le look
}

// Clés publiques Supabase (elles sont faites pour être dans le navigateur ;
// la sécurité est assurée par les règles RLS de la base).
export const SUPABASE_URL = 'https://hhwfxuqafaaotcrlalui.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_uTFJziluoNelwYHxlCjujg_s3YNXu5W'

export const CATEGORIES = ['Haut', 'Bas', 'Chaussures', 'Accessoire']
export const PAYMENTS = ['À la livraison', 'Orange Money', 'Moov Money']
export const STATUS = {
  en_attente: 'En attente',
  confirmee: 'Confirmée',
  en_livraison: 'En livraison',
  livree: 'Livrée',
  annulee: 'Annulée',
}
export const STATUS_FLOW = ['en_attente', 'confirmee', 'en_livraison', 'livree']
