# Suivi de colis : plan du projet

## Pourquoi tous les fichiers s'appellent « page.tsx » ?
Avec Next.js, chaque page du site est un fichier nommé `page.tsx`. Ce qui les distingue, c'est le **dossier** où ils se trouvent :
le chemin du dossier correspond à l'adresse dans le navigateur.

| Adresse dans le navigateur | Fichier à ouvrir | Rôle |
|---|---|---|
| `/` | `app\page.tsx` | Page publique : le client saisit son numéro de suivi |
| `/admin/login` | `app\admin\login\page.tsx` | Connexion administrateur |
| `/admin` | `app\admin\(panel)\page.tsx` | Tableau de bord (statistiques) |
| `/admin/envois` | `app\admin\(panel)\envois\page.tsx` | Liste des envois : recherche, clôture, suppression, corbeille |
| `/admin/envois/<id>` | `app\admin\(panel)\envois\[id]\page.tsx` | Fiche d'un envoi : modifier, ajouter / modifier des événements |
| `/admin/audit` | `app\admin\(panel)\audit\page.tsx` | Journal d'audit |

`(panel)` sert seulement à regrouper les pages admin (il n'apparaît pas dans l'adresse). `[id]` représente l'identifiant d'un envoi.

## Les autres fichiers importants
| Fichier | Rôle |
|---|---|
| `app\admin\(panel)\layout.tsx` | Menu latéral de l'espace admin |
| `app\admin\(panel)\envois\actions.ts` | Actions : créer, modifier, supprimer, restaurer, événements |
| `app\api\track\route.ts` | Recherche publique (avec limite de débit) |
| `app\admin\export\route.ts` | Export CSV |
| `components\TrackMap.tsx` | Carte (Leaflet / OpenStreetMap) de la page publique |
| `components\AdminMap.tsx` | Carte d'édition : placer / déplacer les étapes dans la fiche d'un envoi |
| `lib\geocode.ts` | Retrouve latitude / longitude à partir de la ville et du pays |
| `middleware.ts` | Protection de `/admin` : session, inactivité |
| `app\globals.css` | Tous les styles (couleurs, tableau de bord) |
| `lib\constants.ts` | Statuts et modes de transport |
| `supabase\schema.sql` | Base de données (installation neuve) |
| `supabase\dashboard.sql` | Statistiques du tableau de bord |
| `supabase\tracking_number.sql` | Numéro de suivi automatique |
| `.env.local` | Vos clés Supabase (à ne jamais partager) |

## Position et itinéraire
- Quand le statut change dans la fiche d’un envoi, renseignez aussi le lieu actuel (ville ou latitude/longitude). Cela publie une étape et déplace le dernier point client.
- Sur la carte d’administration, le curseur jaune parcourt le trajet du dernier lieu public vers la destination (ou du départ s’il n’y a pas encore d’étape). Réglez-le puis utilisez « Ajouter » avec le statut correspondant pour enregistrer et publier ce point.
- Pour le mode routier, la carte demande un itinéraire au moteur OSRM à partir des étapes géolocalisées. Le serveur public est prévu pour des essais raisonnables et non commerciaux, limité à une requête par seconde, sans garantie de disponibilité; hébergez votre propre OSRM pour la production.
- Pour le mode maritime, la carte calcule un itinéraire navigable à partir des étapes géolocalisées sur le réseau maritime MARNET d’Eurostat, embarqué avec `searoute-ts`. Aucune clé API n’est nécessaire. Le réseau mondial est simplifié (résolution d’environ 50 km) : il trace les grandes routes maritimes et canaux, mais ne représente pas le suivi AIS d’un navire ni une navigation en temps réel.
- Pour l’aérien et les autres modes, la carte montre une ligne directe indicative, pas un trajet réel. Il faut un fournisseur de routes dédié pour obtenir leurs itinéraires.

## Mettre à jour le projet sans copier fichier par fichier
Depuis le dossier du projet (celui qui contient `package.json`) :
```
$zip = "$env:USERPROFILE\Downloads\suivi-colis.zip"
Expand-Archive -Path $zip -DestinationPath "$env:TEMP\maj" -Force
robocopy "$env:TEMP\maj\suivi-colis" . /E /XD node_modules .next /XF .env.local
```
Votre `.env.local` et `node_modules` ne sont pas touchés. Pour vérifier les pages présentes :
```
Get-ChildItem app -Recurse -Filter page.tsx | ForEach-Object { $_.FullName.Replace((Get-Location).Path + '\', '') }
```
Il doit y avoir exactement 6 lignes (voir le tableau du haut).
