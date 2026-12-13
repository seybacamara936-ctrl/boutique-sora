# SORA Collection — boutique en ligne

Boutique de mode streetwear (Bamako) : **React + Vite** pour l'interface, **Supabase** pour la base de données, la connexion et les photos, **GitHub Pages** pour l'hébergement.

## Fonctionnalités
- Page de connexion obligatoire (inscription, connexion, mot de passe oublié) — Supabase Auth
- « Essaie le look » : carrousel de mannequins (glisser), vue détail avec points sur les vêtements
- Boutique : recherche, filtres par catégorie, tri par prix, badges stock
- Favoris (♥) enregistrés dans la base
- Sac : quantités, tailles, commande enregistrée en base (prix et stock vérifiés côté serveur) puis envoyée sur WhatsApp
- Mon compte : infos personnelles + suivi des commandes (en attente → confirmée → en livraison → livrée)
- Espace admin : tableau de bord (chiffre d'affaires, ventes, stock faible), commandes en temps réel, gestion des produits avec envoi de photos

## Réglages
Tout est dans `src/lib/config.js` : nom de la marque, numéro WhatsApp, remise du look.

## Lancer en local
```bash
npm install
npm run dev
```

## Base de données
Le schéma SQL (tables, sécurité RLS, fonction `place_order`) est dans `supabase/schema.sql`.
Le compte `bamousalifcamara@gmail.com` devient automatiquement **admin** à l'inscription.
