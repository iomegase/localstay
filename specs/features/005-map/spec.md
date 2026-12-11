# Spec — 005 Map

## Metadata

```yaml
id: 005-map
title: "Carte Mapbox interactive"
status: approved
mvp: 1
owner: ""
created_at: 2026-05-20
updated_at: 2026-08-31
depends_on: [003-poi-list, 004-poi-detail]
```

---

## Context

La carte est un accès alternatif aux POI, complémentaire à la liste. Elle permet au Tourist de visualiser spatialement les POI d'une catégorie, de voir ceux qui sont proches de lui, et d'accéder à leur fiche en cliquant sur un marker. Elle est accessible depuis la liste des POI et depuis la fiche détaillée. Chaque chargement de carte est une unité facturée par Mapbox — l'implémentation doit minimiser les rechargements inutiles.

Décision Product Owner du 2026-08-31 : la carte interactive de catégorie, ses
markers et ses popups restent des interactions du guide de séjour privé. Elles
ne sont pas déplacées vers `/decouvrir`. La découverte publique conserve la
mini-carte statique de la fiche POI prévue par la spec 041 ; les AC-01-01 et
AC-02-01 à AC-02-03 ne s'appliquent pas à la liste publique `/decouvrir`.

---

## Glossary References

- **Map Load** : chargement d'une instance Mapbox (unité de facturation)
- **POI** : point d'intérêt avec coordonnées GPS (latitude, longitude)
- **Tourist** : utilisateur sans compte

---

## User Stories

### US-01 — Voir les POI sur la carte

**As a** Tourist
**I want to** voir les POI d'une catégorie sur une carte
**So that** je puisse choisir en fonction de leur position géographique

#### Acceptance Criteria

- **AC-01-01**: Given une liste de POI chargée, When le Tourist clique "Voir la carte", Then la carte Mapbox s'affiche avec un marker par POI
- **AC-01-02**: Given la carte affichée, When elle charge, Then elle est centrée sur le centre géographique de la City
- **AC-01-03**: Given plusieurs POI proches, When ils s'affichent, Then un clustering des markers est appliqué (regroupement visuel)

### US-02 — Interagir avec un marker

**As a** Tourist
**I want to** cliquer sur un marker de la carte
**So that** je voie les informations rapides du POI

#### Acceptance Criteria

- **AC-02-01**: Given un marker visible, When le Tourist clique dessus, Then une popup s'affiche avec : nom, photo thumbnail, note, bouton "Voir la fiche"
- **AC-02-02**: Given une popup ouverte, When le Tourist clique "Voir la fiche", Then il est redirigé vers la fiche détaillée du POI
- **AC-02-03**: Given une popup ouverte, When le Tourist clique ailleurs sur la carte, Then la popup se ferme

### US-03 — Carte dans la fiche POI

**As a** Tourist
**I want to** voir la position d'un POI sur une mini-carte dans sa fiche
**So that** je me repère visuellement avant de partir

#### Acceptance Criteria

- **AC-03-01**: Given une fiche POI, When elle s'affiche, Then une mini-carte Mapbox affiche le marker du POI
- **AC-03-02**: Given une mini-carte, When elle est affichée, Then elle est non-interactive (pas de zoom, pas de drag) et utilise un zoom statique rapproché par défaut (`zoom = 16`) pour mieux situer le POI.

### US-04 — Filtrer la carte par catégorie

**As a** Tourist en séjour actif
**I want to** filtrer les POI recommandés sur la carte par Category
**So that** je repère rapidement les restaurants, randonnées ou services qui m'intéressent

#### Acceptance Criteria

- **AC-04-01**: Given la carte `/map` des recommandations Owner, When le Tourist ouvre le menu filtre, Then un side menu liste "Tous" puis chaque Category présente dans les POI visibles avec icône, couleur et compteur.
- **AC-04-02**: Given une Category du side menu, When le Tourist la sélectionne, Then seuls les markers de cette Category restent affichés et la carte se recentre sur ces POI, sans afficher de compteur flottant de lieux recommandés sur la carte.
- **AC-04-03**: Given un filtre Category actif, When le Tourist sélectionne "Tous" ou ferme le menu, Then tous les markers recommandés sont de nouveau disponibles sans nouveau chargement Mapbox.

---

## Business Rules

- **BR-01**: La carte est un Client Component (`"use client"`) — Mapbox GL JS nécessite le DOM
- **BR-02**: La carte ne se charge qu'au moment où elle devient visible (lazy load / Intersection Observer) pour minimiser les Map Loads
- **BR-03**: Le token Mapbox est exposé côté client via `NEXT_PUBLIC_MAPBOX_TOKEN` — il doit être restreint aux domaines autorisés dans le dashboard Mapbox
- **BR-04**: La mini-carte de la fiche POI est un canvas statique (snapshot Mapbox Static Images API) — pas un Map Load complet
- **BR-05**: Le clustering est activé pour les vues avec plus de 10 markers
- **BR-06**: Le filtrage par Category de `/map` est un état client local : il ne déclenche pas de nouvelle query serveur ni de nouveau chargement Mapbox.

---

## Data Model

> Aucun nouveau modèle — les coordonnées sont sur `PointOfInterest` (latitude, longitude).

---

## API Contract

> Aucune route API dédiée — la carte consomme les endpoints existants :
> - `GET /api/cities/{slug}/categories/{category-slug}/pois` pour les markers
> - `GET /api/cities/{slug}/categories/{category-slug}/pois/{poi-slug}` pour la popup

```yaml
# Endpoint Mapbox Static Images (externe, pas de route interne)
# GET https://api.mapbox.com/styles/v1/mapbox/light-v11/static/
#     pin-s+ef4444({lng},{lat})/{lng},{lat},{zoom}/{width}x{height}
#     ?access_token={MAPBOX_TOKEN}
# Utilisé pour les mini-cartes statiques dans les fiches POI
```

---

## Mockup de référence

> - `docs/DAT/diagrams/mockups/005-map/carte-liste-des-pois.html` — Vue carte + liste POI en toggle
> - `docs/DAT/diagrams/mockups/005-map/carte.png` — Screenshot carte de référence visuelle
>
> **Design system observé :** carte `h-[520px] rounded-[2.4rem]`, header transparent flottant, bouton filtre glassmorphism, toggle carte/liste en bas.

## UI Behaviour

### Composant : FullMap (carte plein écran)

- Basculement liste ↔ carte via toggle button en haut de page
- Hauteur : 100vh - header height
- Markers custom avec couleur de la catégorie
- Clustering activé si > 10 POI
- Contrôles zoom +/- visibles
- Bouton "Retour à la liste" en overlay

### Composant : MiniMap (carte statique dans fiche POI)

- Image statique Mapbox Static Images API (pas un Map Load), style monochrome `light-v11`
- Dimensions : 100% largeur × 180px hauteur
- Non-interactive
- Zoom statique par défaut : `16`
- Marker rouge `#ef4444` sur le POI
- Lien vers la carte complète au clic

### Composant : Popup (info-bulle marker)

- Photo thumbnail 80×80px
- Nom du POI (max 2 lignes)
- Note avec étoile
- Bouton "Voir la fiche" → navigation vers fiche POI
- Animation slide-up sur mobile

### Composant : Category Side Menu (`/map` recommandations Owner)

- Bouton filtre flottant en overlay, accessible au clavier, affiché comme une languette blanche ancrée au bord gauche de la carte avec coins droits arrondis et ombre légère, sans masquer le bouton fermer.
- Ouverture d'un panneau latéral gauche mobile-first avec backdrop.
- Entrée "Tous" en premier, puis une entrée par Category présente dans les POI recommandés affichables.
- Chaque entrée Category affiche l'icône, la couleur, le nom et le nombre de POI.
- Sélection unique : une seule Category peut être active à la fois.
- Aucun compteur flottant de lieux recommandés n'est affiché sur la carte, y compris quand un filtre Category est actif.
- Les markers hors Category active sont retirés de la carte ; au retour sur "Tous", tous les markers reviennent.
- La carte se recentre sur les POI visibles quand le filtre change.
- En mode séjour actif, si le Lodging possède des coordonnées géocodées, `/map` affiche un pin logement discret et pulsant, visuellement distinct des markers POI et sans interaction popup. Au survol ou focus du pin logement, une mini-card blanche affiche la photo du logement si disponible et le nom du Lodging.
  *(Précision PO du 2026-12-11, carte du guide privé `GuideMapView`)* : le pulse est un halo rose `#DB2777` autour de la maison (pas de clignotement), supprimé si l'appareil demande moins d'animations (`prefers-reduced-motion`) ; la maison s'affiche au-dessus des markers POI.
- Le sélecteur de fond de carte `Plan / IGN / Satellite` est affiché comme un contrôle segmenté lisible : l'option active possède un contraste texte/fond explicite, et les états hover restent limités aux options inactives.

---

## Acceptance Criteria Summary

| ID | Description | Test type |
|---|---|---|
| AC-01-01 | Carte avec markers affichée au clic | e2e |
| AC-01-02 | Carte centrée sur City | unit |
| AC-01-03 | Clustering si markers proches | unit |
| AC-02-01 | Clic marker → popup avec infos | e2e |
| AC-02-02 | Clic "Voir la fiche" → fiche POI | e2e |
| AC-02-03 | Clic hors popup → fermeture | e2e |
| AC-03-01 | Mini-carte visible dans fiche POI | integration |
| AC-03-02 | Mini-carte non-interactive avec zoom statique rapproché | unit |
| AC-04-01 | Side menu catégories sur `/map` avec "Tous", icône, couleur, compteur, pin logement et mini-card photo si coordonnées disponibles | unit |
| AC-04-02 | Sélection Category filtre markers et recentrage sans compteur flottant | unit |
| AC-04-03 | Retour à "Tous" restaure tous les markers sans fetch | unit |

---

## Out of Scope

- Géolocalisation GPS du Tourist (consentement requis)
- Tracé d'itinéraire sur la carte plein écran (uniquement fiche randonnée)
- Filtres avancés sur la carte : multi-sélection, recherche texte, distance, horaires ou favoris

---

## Open Questions

| ID | Question | Owner | Due | Resolution |
|---|---|---|---|---|
| OQ-01 | Style de carte Mapbox : streets, outdoors, ou custom ? | owner | - | **Resolved** : carte plein écran `outdoors` pour le contexte alpin ; mini-carte fiche POI `light-v11` monochrome avec marker rouge pour lisibilité. |
| OQ-02 | Faut-il un toggle liste/carte sur la page catégorie ou une page carte dédiée ? | owner | - | **Resolved** : Toggle sur la page catégorie (même URL, état client) |
| OQ-03 | La carte interactive de catégorie doit-elle être restaurée sur `/decouvrir` ? | Product Owner | 2026-08-31 | **Résolu** — Non. Elle reste dans le guide de séjour privé ; la fiche publique conserve uniquement sa mini-carte statique. |
