# Fonctions serveur (Supabase Edge Functions)

Déjà déployées sur le projet `boutique-sora` :

- **paydunya-create** : crée la facture PayDunya d'une commande et renvoie le lien de paiement.
- **paydunya-ipn** : reçoit la notification de PayDunya, vérifie le hash et le statut, puis marque la commande « payée ».

Secrets à enregistrer (Supabase → Edge Functions → Secrets) :
`PAYDUNYA_MASTER_KEY`, `PAYDUNYA_PRIVATE_KEY`, `PAYDUNYA_TOKEN`, `PAYDUNYA_MODE` (`test` ou `live`).
