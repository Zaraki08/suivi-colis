# Recette (agent vérification) — état V1
| # | Critère du cahier des charges | Statut | Où |
|---|---|---|---|
| 1 | Admin crée un envoi, numéro unique | OK | index unique `upper(tracking_number)` + `createShipment` |
| 2 | Client sans compte, message clair si inconnu | OK | `/api/track` 404 |
| 3 | Chronologie ordonnée, événements publics seulement | OK | RPC `get_public_tracking` |
| 4 | Carte sans simulation GPS | PARTIEL | coordonnées exposées par la RPC ; composant carte à brancher |
| 5 | Notes internes jamais publiques | OK | RPC ne les renvoie pas, anon sans accès aux tables |
| 6 | Sans session : admin bloqué ; déconnexion invalide | OK | `middleware.ts` + `logout` |
| 7 | Mobile + réduction des animations | OK | `globals.css` |
## À faire avant production
- Carte (Leaflet/MapLibre) ; édition/masquage/clôture/restauration ; vue du journal d'audit.
- Créer le 1er admin : Auth > Users, puis `insert into admin_profiles(user_id,role) values('<uuid>','admin');`
- Désactiver l'inscription publique (Auth > Providers > Email > "Allow new users to sign up" = off) ; activer MFA ; règles anti-brute-force Auth.
- Limite de débit distribuée (Upstash) ; politique de confidentialité et durée de conservation ; sauvegardes.
- Tester les RLS avec les rôles anon et authenticated avant lancement.
