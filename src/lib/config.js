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
export const ONLINE = 'Paiement en ligne' // Orange Money, Moov, carte via PayDunya

// Guide des tailles affiché sur la page produit
export const SIZE_GUIDE = {
  Haut: { head: ['Taille', 'Tour de poitrine', 'Longueur'], rows: [['XS', '84–88 cm', '68 cm'], ['S', '88–94 cm', '70 cm'], ['M', '94–100 cm', '72 cm'], ['L', '100–106 cm', '74 cm'], ['XL', '106–112 cm', '76 cm']] },
  Bas: { head: ['Taille', 'Tour de taille', 'Équivalent'], rows: [['28', '71 cm', 'XS'], ['30', '76 cm', 'S'], ['32', '81 cm', 'M'], ['34', '86 cm', 'L'], ['36', '91 cm', 'XL']] },
  Chaussures: { head: ['Pointure EU', 'Longueur du pied'], rows: [['40', '25,4 cm'], ['41', '26 cm'], ['42', '26,7 cm'], ['43', '27,3 cm'], ['44', '28 cm'], ['45', '28,6 cm']] },
}
export const STATUS = {
  en_attente: 'En attente',
  confirmee: 'Confirmée',
  en_livraison: 'En livraison',
  livree: 'Livrée',
  annulee: 'Annulée',
}
export const STATUS_FLOW = ['en_attente', 'confirmee', 'en_livraison', 'livree']
