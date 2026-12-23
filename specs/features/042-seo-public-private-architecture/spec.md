# Spec — 042 SEO Public / Private Architecture

## Metadata

```yaml
id: 042-seo-public-private-architecture
title: "Séparation SEO entre contenus publics et guide privé"
status: approved
mvp: 2
owner: "Product Owner"
created_at: 2026-08-28
updated_at: 2026-10-05
depends_on:
  - 006-qr-code
  - 028-lodging-showcase-seo
  - 029-blog-editorial
  - 031-public-marketing-site
  - 034-private-guide-app
  - 041-public-local-discovery
bounded_context: seo
implementation_gate: "Conception initiale validée le 2026-08-28 ; extension auth noindex validée par le Product Owner le 2026-09-01"
supersedes:
  - "028 et 031 pour les URL publiques de logements"
  - "031 pour la destination canonique d'une entrée QR avec Lodging ; confirme 034"
  - "006 pour la destination publique d'un QR City historique sans Lodging"
  - "041 BR-20 et Out of Scope pour la migration des logements"
```

## Context

MyStay expose aujourd'hui sous le même namespace `/guide` des contenus publics
indexables et des surfaces privées liées à un séjour. Les fiches logement
publiques utilisent aussi `/guide/{ville}/logements/{slug}`, tandis que les POI
publics ont déjà leur espace canonique sous `/decouvrir`.

Cette superposition crée un risque d'indexation des guides privés, de contenus
dupliqués après rewrite vers `/acces-reserve`, de canonical contradictoires et
d'URL contenant un identifiant de Lodging. La cible sépare strictement :

- le marketing et les logements publics sous `/` et `/logements` ;
- la découverte locale publique sous `/decouvrir` ;
- le guide voyageur privé sous `/sejour` ;
- `/guide` comme couche de compatibilité temporaire, jamais comme support SEO.

La migration doit préserver tous les QR déjà imprimés et toutes les anciennes
URL publiques au moyen de redirections permanentes lorsqu'un équivalent public
existe.

## Glossary References

- **GEO**
- **Guide**
- **Lodging**
- **Lodging Public Profile**
- **POI**
- **QR Code**
- **Tourist**
- **VacationRental Structured Data**

## User Stories

### US-01 — Ne pas indexer un séjour privé

**As a** Tourist utilisant un guide de logement

**I want to** conserver un espace privé absent des moteurs de recherche

**So that** le contexte de mon séjour et ses anciennes URL ne deviennent pas des pages SEO

#### Acceptance Criteria

- **AC-01-01**: Given `/sejour` ou un de ses descendants, When la page est
  rendue, Then ses metadata contiennent `index: false`, `follow: false` et
  `noarchive: true`.
- **AC-01-02**: Given `/le-logement`, `/nos-recommandations`, `/map`,
  `/mes-favoris`, `/contact`, `/services-prives` ou une ancienne route privée
  équivalente, When elle est rendue, Then les mêmes directives robots sont
  présentes.
- **AC-01-03**: Given une surface privée demandée sans séjour valide, When le
  proxy affiche l'accès réservé, Then `/acces-reserve` est `noindex`, aucun
  contenu privé n'est chargé et l'URL demandée ne devient pas une page
  indexable dupliquée.
- **AC-01-04**: Given `robots.txt`, When un moteur le lit, Then les surfaces
  privées ne sont pas bloquées par une règle qui empêcherait la lecture du
  `noindex`.
- **AC-01-05**: Given `/auth/login`, `/auth/register`,
  `/auth/forgot-password` ou `/auth/reset-password`, When la page est rendue,
  Then le layout commun applique `index: false`, `follow: false` et
  `noarchive: true`, sans changement visuel ni blocage de `/auth` dans
  `robots.txt`.

### US-02 — Publier les logements sous une URL propre

**As a** visiteur public

**I want to** consulter un logement sur `/logements/{slug}`

**So that** la fiche ne soit pas confondue avec le guide privé

#### Acceptance Criteria

- **AC-02-01**: Given un Lodging Public Profile publié, actif et non supprimé,
  When `/logements/{slug}` est demandé, Then la fiche répond 200 avec le
  `MarketingShell` existant et les données de la spec 028.
- **AC-02-02**: Given un slug inconnu, non publié, inactif ou supprimé, When la
  route courte est demandée, Then elle répond 404 avec des metadata
  non indexables.
- **AC-02-03**: Given `/guide/{ville}/logements/{slug}`, When le logement public
  existe, Then la réponse est une redirection permanente 308 vers
  `/logements/{slug}`.
- **AC-02-04**: Given `/guide/{ville}/logements`, When la liste historique est
  demandée sans entrée QR, Then la réponse est une redirection permanente 308
  vers `/logements`.
- **AC-02-05**: Given un logement public, When ses cards, metadata, canonical,
  OpenGraph, breadcrumbs et JSON-LD sont générés, Then ils utilisent tous
  `/logements/{slug}`.

### US-03 — Préserver les QR et les séjours existants

**As a** Tourist utilisant un QR déjà imprimé

**I want to** continuer à ouvrir mon guide privé

**So that** la migration SEO soit transparente

#### Acceptance Criteria

- **AC-03-01**: Given `/guide/{ville}?lodging={uuid}` avec un Lodging valide,
  When l'URL est ouverte, Then le cookie séjour existant est posé ou renouvelé
  et la destination est `/sejour?lodging={uuid}`.
- **AC-03-02**: Given une URL `/guide/*` portant `?lodging={uuid}`, When elle
  correspond à une entrée QR ou à une navigation privée compatible, Then la
  branche séjour est évaluée avant toute redirection SEO.
- **AC-03-03**: Given un séjour valide, When une ancienne surface privée
  compatible sous `/guide` est utilisée, Then elle reste fonctionnelle et
  `noindex` pendant la période de migration.
- **AC-03-04**: Given un UUID invalide, When il est fourni dans `lodging`, Then
  il n'est ni stocké comme cookie ni inclus dans une URL du sitemap.
- **AC-03-05**: Given un QR City historique `/guide/{ville}` sans paramètre
  Lodging, When il est ouvert, Then il redirige en 308 vers
  `/decouvrir/{ville}` si la City est publiable, sinon vers le hub public
  `/decouvrir`; aucune donnée de séjour n'est exposée.

### US-04 — Conserver `/decouvrir` comme source publique des POI

**As a** visiteur ou un moteur de recherche

**I want to** trouver les POI publiés uniquement sous `/decouvrir`

**So that** chaque adresse dispose d'une URL publique canonique unique

#### Acceptance Criteria

- **AC-04-01**: Given un POI publié et éligible selon la spec 041, When son
  ancienne URL `/guide/{ville}/{categorie}/{poi}` est demandée anonymement,
  Then elle redirige en 308 vers `/decouvrir/{ville}/{categorie}/{poi}`.
- **AC-04-02**: Given une ancienne URL ville ou catégorie possédant un
  équivalent public, When elle est demandée anonymement, Then elle redirige en
  308 vers son équivalent `/decouvrir`.
- **AC-04-03**: Given un contenu non publié ou sans équivalent public, When une
  ancienne URL SEO est demandée anonymement, Then elle répond 404 et ne révèle
  aucune donnée privée.
- **AC-04-04**: Given toute page `/decouvrir`, When ses metadata et JSON-LD sont
  générés, Then son canonical pointe vers elle-même et aucun contexte Lodging
  n'est lu.

### US-05 — Exposer un graphe SEO cohérent

**As a** moteur de recherche ou un système génératif

**I want to** recevoir des metadata et données structurées cohérentes

**So that** MyStay, ses logements et ses adresses publiques soient compris sans ambiguïté

#### Acceptance Criteria

- **AC-05-01**: Given la homepage, When ses metadata sont générées, Then son
  titre absolu est `Conciergerie dans le Pays du Mont-Blanc | MyStay`, sa
  description présente la conciergerie locale, la préparation des logements et
  l'accueil voyageurs dans le Pays du Mont-Blanc, et son canonical est `/`.
  (Amendé le 2026-10-01 : la requête « Conciergerie à Saint-Gervais-les-Bains »
  est laissée à la landing `/conciergerie/saint-gervais-les-bains` pour éviter
  la cannibalisation — décision du Product Owner.)
- **AC-05-02**: Given le schéma `Organization`, When il est émis, Then son
  `@id` stable est `https://www.mystay.city/#organization` et seules des
  informations réellement connues et publiques sont incluses.
- **AC-05-03**: Given un logement public, When `LodgingBusiness` ou
  `VacationRental` est émis, Then son URL est la route courte et sa relation à
  l'organisation utilise le `@id` stable.
- **AC-05-04**: Given un POI public, When sa catégorie ou sous-catégorie permet
  un mapping sans ambiguïté, Then le type Schema.org spécialisé est utilisé ;
  sinon `LocalBusiness` reste le fallback.
- **AC-05-05**: Given une donnée structurée, When elle est inspectée, Then tous
  les faits balisés sont visibles sur la page et issus de données MyStay
  validées.
- **AC-05-06**: Given la homepage, When elle est rendue, Then elle émet en plus
  (1) un `FAQPage` reprenant exactement les questions et réponses visibles de
  sa FAQ et (2) un `Service` « Conciergerie de location saisonnière » dont le
  `provider` est l'organisation (`@id` stable), l'`areaServed` le « Pays du
  Mont-Blanc » et les communes affichées dans « Notre territoire », et
  l'`hasOfferCatalog` les cinq prestations visibles (titre et texte des
  cartes « Nos services ») ; aucun prix, avis, téléphone ou adresse n'est
  ajouté. Décision du Product Owner (2026-10-01).

### US-06 — Publier uniquement des URL indexables dans le sitemap

**As a** moteur de recherche

**I want to** recevoir un sitemap limité aux pages publiques canoniques

**So that** je ne parcours aucun séjour, token ou doublon historique

#### Acceptance Criteria

- **AC-06-01**: Given le sitemap, When il est généré, Then il contient les
  pages marketing indexables, `/logements`, les fiches `/logements/{slug}`
  publiées, `/decouvrir/*` publié et `/blog/*` publié.
- **AC-06-02**: Given le sitemap, When il est inspecté, Then `/sejour`,
  `/guide`, `/acces-reserve`, `/contact`, `/le-logement`,
  `/nos-recommandations`, `/map`, `/mes-favoris`, `/services-prives`, les
  espaces authentifiés et les API sont absents.
- **AC-06-03**: Given toute entrée de sitemap, When son URL est validée, Then
  elle ne contient ni query string, ni UUID, ni token de séjour.
- **AC-06-04**: Given les pages publiques indexables, When leurs metadata sont
  inspectées, Then chacune possède son canonical propre et aucun canonical
  global accidentel n'est hérité.

### US-07 — Préserver l'accessibilité et réduire le coût des polices

**As a** visiteur mobile

**I want to** pouvoir agrandir la page et charger seulement les polices utiles

**So that** le site reste accessible et performant

#### Acceptance Criteria

- **AC-07-01**: Given le viewport racine, When il est généré, Then il ne
  contient ni `maximumScale: 1` ni `userScalable: false`.
- **AC-07-02**: Given les cartes Mapbox, When le zoom de page est réactivé,
  Then leurs contrôles et gestes propres restent fonctionnels.
- **AC-07-03**: Given les familles chargées dans le root layout, When leur usage
  est audité, Then une famille inutilisée est retirée et une famille
  décorative ponctuelle utilise `preload: false` lorsque Next.js le permet.
- **AC-07-04**: Given les surfaces existantes, When l'optimisation des fonts est
  appliquée, Then aucun rendu utilisant réellement une famille n'est modifié.

## Business Rules

- **BR-01**: Les espaces indexables sont `/`, les pages marketing explicitement
  publiées, `/logements`, `/logements/{slug}`, `/decouvrir/*` et `/blog/*`.
- **BR-02**: `/sejour/*`, `/guide/*` en mode privé, `/acces-reserve`,
  `/le-logement`, `/nos-recommandations`, `/map`, `/mes-favoris`, `/contact`,
  `/services-prives` et leurs anciennes équivalences sont privés et portent
  `noindex`, `nofollow`, `noarchive`.
- **BR-03**: `/contact` n'est pas une page marketing dans cette feature. Elle
  est retirée du sitemap et reste non indexable jusqu'à une spec publique
  dédiée.
- **BR-04**: Les surfaces privées restent crawlables afin que les moteurs
  puissent lire `noindex`. `robots.txt` ne constitue jamais leur seul contrôle.
- **BR-05**: Le contrôle d'accès applicatif reste obligatoire ; les metadata
  robots ne sont pas une mesure de sécurité.
- **BR-05A**: Les routes fonctionnelles d'authentification `/auth/*` restent
  crawlables mais non indexables. Leur politique robots provient du layout
  Auth commun et elles restent absentes du sitemap.
- **BR-06**: La branche QR avec un UUID valide est évaluée avant toute
  redirection SEO ou règle de confinement `/guide`.
- **BR-07**: La destination canonique d'une entrée QR est `/sejour`, ce qui
  remplace les destinations historiques `/nos-recommandations` définies dans
  la spec 031 lorsqu'un UUID Lodging valide est présent.
- **BR-07A**: Un QR City historique de la spec 006 sans contexte Lodging reste
  fonctionnel comme accès public : il redirige vers la City `/decouvrir`
  éligible ou, à défaut, vers le hub `/decouvrir`. Il n'active aucun séjour.
- **BR-08**: `/guide` ne sert plus de support SEO public. Il reste uniquement
  une couche de redirection publique et de compatibilité privée temporaire.
- **BR-09**: Les POI publics ont exclusivement `/decouvrir` comme namespace
  canonique, conformément à la spec 041.
- **BR-10**: Un contenu historique ne redirige en 308 que si son équivalent
  public est publié et éligible. Sans équivalent, la réponse anonyme est 404.
- **BR-11**: Les Lodging Public Profiles utilisent un slug globalement unique.
  Un slug publié reste stable et ne peut pas être changé automatiquement.
- **BR-12**: Avant la migration d'unicité, un audit en lecture seule recherche
  les collisions. Aucun doublon n'est renommé sans validation explicite du
  Product Owner.
- **BR-13**: Après résolution des collisions éventuelles, Prisma impose
  `@unique` sur `LodgingPublicProfile.slug`. Les slugs futurs en conflit sont
  suffixés de manière lisible, en privilégiant le slug City.
- **BR-14**: Une URL publique de logement est toujours
  `/logements/{lodging-slug}`. Le City slug ne fait pas partie du chemin.
- **BR-15**: Les cards, liens marketing, liens blog ou `/decouvrir`, metadata,
  OpenGraph, canonical, breadcrumbs, sitemap et JSON-LD utilisent la même URL
  courte.
- **BR-16**: Le sitemap n'accepte aucune query string, aucun UUID et aucun
  token. Les entrées sont construites depuis des enregistrements publiés,
  actifs et non soft-deleted.
- **BR-17**: Aucun canonical global n'est défini dans le root layout. Chaque
  page indexable définit le sien.
- **BR-18**: La homepage utilise un titre et une description propres à la
  conciergerie. Les valeurs par défaut du site restent des fallbacks, jamais le
  positionnement sémantique forcé de `/`.
- **BR-19**: `Organization` utilise l'`@id`
  `https://www.mystay.city/#organization`. `name`, `url`, `logo`,
  `description`, `email`, `telephone`, `areaServed` et `sameAs` ne sont émis
  que lorsque leur valeur est publique et vérifiée.
  `areaServed` se limite aux communes actuellement couvertes confirmées par le
  Product Owner : Saint-Gervais-les-Bains et Saint-Nicolas-de-Véroce.
- **BR-20**: `LodgingBusiness` et `VacationRental` référencent l'organisation
  stable comme `provider` lorsque le schéma logement est éligible.
- **BR-21**: Le mapping POI autorisé est : restaurant → `Restaurant`,
  boulangerie → `Bakery`, bar → `BarOrPub`, hôtel → `Hotel`, magasin → `Store`,
  spa → `DaySpa`, musée → `Museum`, activité touristique →
  `TouristAttraction`. Toute taxonomie ambiguë utilise `LocalBusiness`.
- **BR-22**: Le mapping Schema.org est déterministe, testé et basé sur les
  slugs canoniques de Category/SubCategory ; aucun type n'est déduit librement
  depuis le texte descriptif.
- **BR-23**: Les faits du JSON-LD sont issus des champs structurés MyStay et
  doivent être visibles dans la page correspondante.
- **BR-24**: Le root viewport autorise le pinch-to-zoom. Le comportement
  Mapbox reste géré par les composants carte.
- **BR-25**: Les polices réellement utilisées sont conservées. Les polices
  inutilisées sont retirées ; les familles décoratives ponctuelles évitent le
  preload initial lorsque possible.
- **BR-26**: Cette migration ne refait aucun design et ne modifie aucune valeur
  métier logement ou POI.
- **BR-27**: Les helpers de routage séparent au minimum la détection QR, les
  routes marketing, les routes privées, les anciennes URL SEO et la validation
  du cookie séjour. Leurs priorités sont couvertes par des tests unitaires.
- **BR-28**: Les redirections ne suppriment aucune route requise pour un séjour
  actif avant que son remplacement `/sejour` soit livré et testé.

## Data Model

La migration remplace l'unicité par City du slug public logement par une
unicité globale. Aucun autre champ n'est ajouté.

```prisma
model LodgingPublicProfile {
  id         String   @id @default(uuid())
  created_at DateTime @default(now())
  updated_at DateTime @updatedAt
  deleted_at DateTime?

  lodging_id String  @unique
  lodging    Lodging @relation(fields: [lodging_id], references: [id])

  city_id String
  city    City   @relation(fields: [city_id], references: [id])

  slug String @unique

  // Les autres champs de la spec 028 restent inchangés.
}
```

Invariants :

- l'unicité porte aussi sur les lignes soft-deleted afin qu'une URL publique ne
  soit jamais réattribuée à un autre logement ;
- un audit de collisions précède la migration ;
- une collision bloque la migration tant qu'une résolution Product Owner n'est
  pas fournie ;
- aucun enregistrement n'est supprimé physiquement.

## API Contract

Aucune nouvelle route API n'est introduite.

- Les Server Components publics lisent directement les queries Prisma du
  bounded context `lodging-showcase`.
- Les routes API historiques de la spec 028 restent disponibles pour leurs
  consommateurs existants ; leurs DTO conservent `city_slug`, mais les liens
  publics exposés utilisent `/logements/{slug}`.
- Les payloads de mutation de profil existants continuent d'être validés avec
  Zod et doivent retourner l'erreur structurée existante en cas de slug déjà
  utilisé.

## UI Behaviour

### Pages publiques

- `/` conserve son design et reçoit uniquement des metadata propres à la
  conciergerie.
- `/logements` conserve son listing marketing global.
- `/logements/{slug}` réutilise sans refonte la fiche logement et le
  `MarketingShell` des specs 028 et 031.
- `/decouvrir/*` conserve les vues de la spec 041 et leurs canonical propres.
- `/blog/*`, `/concept`, `/seminaires` et `/confier-mon-logement` conservent
  leur rendu et reçoivent ou gardent leur canonical propre.

### Pages privées

- Un layout privé partagé applique les metadata robots aux pages `/sejour/*`.
- Les routes privées historiques qui ne peuvent pas encore rejoindre ce layout
  réutilisent une constante metadata partagée afin d'obtenir exactement les
  mêmes directives sans divergence.
- `/acces-reserve` n'affiche aucune donnée Lodging et reste non indexable.
- `/contact` reste une surface privée dans cette feature, même si son composant
  possède encore un rendu sans Lodging ; elle n'apparaît jamais dans le
  sitemap.
- Les routes `/auth/login`, `/auth/register`, `/auth/forgot-password` et
  `/auth/reset-password` héritent toutes de la politique robots privée depuis
  leur layout commun, sans modification de leur rendu.

### Redirections et erreurs

- Les redirections historiques publiques sont 308 et conservent uniquement les
  paramètres non sensibles explicitement autorisés. Aucun UUID ou token n'est
  propagé vers une URL publique.
- Les contenus inconnus, non publiés ou inéligibles répondent 404 aux visiteurs
  anonymes.
- Un UUID `lodging` invalide est ignoré par la branche QR puis traité par le
  contrôle d'accès normal.
- Une erreur Prisma n'expose aucun détail interne et ne transforme jamais une
  surface privée en contenu public.

## Acceptance Criteria Summary

| ID | Description | Test type |
|---|---|---|
| AC-01-01 | `/sejour/*` porte noindex/nofollow/noarchive | unit + integration |
| AC-01-02 | Anciennes routes privées portent les mêmes robots | unit + integration |
| AC-01-03 | Rewrite accès réservé sans page indexable dupliquée | integration + e2e |
| AC-01-04 | robots.txt laisse lire le noindex | unit |
| AC-01-05 | `/auth/*` porte noindex/nofollow/noarchive via son layout commun | integration |
| AC-02-01 | Fiche `/logements/{slug}` publiée → 200 | integration + e2e |
| AC-02-02 | Fiche non publique → 404/noindex | integration |
| AC-02-03 | Ancienne fiche logement → 308 | unit + e2e |
| AC-02-04 | Ancienne liste City → `/logements` | unit + e2e |
| AC-02-05 | Liens, canonical, OG, breadcrumbs et JSON-LD migrés | unit + integration |
| AC-03-01 | QR valide → cookie et `/sejour` | unit + e2e |
| AC-03-02 | Priorité QR sur SEO | unit + e2e |
| AC-03-03 | Compatibilité privée `/guide` | regression + e2e |
| AC-03-04 | UUID invalide absent du cookie/sitemap | unit + contract |
| AC-03-05 | QR City historique → découverte publique | unit + e2e |
| AC-04-01 | Ancien POI public → 308 `/decouvrir` | unit + e2e |
| AC-04-02 | Ancienne ville/catégorie → 308 si publiée | unit + e2e |
| AC-04-03 | Ancien contenu non public → 404 | security regression + e2e |
| AC-04-04 | `/decouvrir` auto-canonical sans Lodging | unit + integration |
| AC-05-01 | Metadata homepage conciergerie | unit + integration |
| AC-05-02 | Organization avec `@id` stable et faits connus | unit |
| AC-05-03 | Schemas logement sur URL courte et provider stable | unit |
| AC-05-04 | Mapping POI spécialisé avec fallback | unit |
| AC-05-05 | Parité JSON-LD / contenu visible | unit + integration |
| AC-05-06 | FAQPage + Service sur la homepage | unit + integration |
| AC-06-01 | Sitemap contient seulement les espaces publics | unit + contract |
| AC-06-02 | Toutes les surfaces privées sont exclues | unit + contract |
| AC-06-03 | Aucun token, UUID ou query dans le sitemap | unit + security regression |
| AC-06-04 | Canonical propre à chaque page publique | unit + integration |
| AC-07-01 | Pinch-to-zoom autorisé | unit |
| AC-07-02 | Zoom Mapbox préservé | e2e |
| AC-07-03 | Polices inutiles ou preload superflu supprimés | unit + build inspection |
| AC-07-04 | Rendu typographique existant préservé | integration + e2e |

## Amendements

- **2026-10-05 (audit SEO/GEO, constat C-03)** : sans séjour actif, le proxy
  ne réécrit plus toute URL inconnue vers `/acces-reserve` (soft 404 en 200).
  Seules les routes invitées listées dans `isPrivateGuestPath`
  (`/sejour`, `/le-logement`, `/map`, `/mes-favoris`, `/nos-recommandations`,
  `/services-prives`, `/contact`, et leurs descendants) gardent l'écran
  « Accès par lien » ; les autres URL atteignent le 404 de Next. Un test
  impose que chaque route de premier niveau de `(public)` soit classée
  marketing ou privée.
- **2026-10-05 (Product Owner) — page 404 du site** : `src/app/not-found.tsx`
  remplace la 404 anglaise par défaut de Next pour les URL inconnues et les
  `notFound()` hors du guide. Message en français, logo, liens vers Accueil,
  Nos logements, Découvrir, Journal et contact ; titre « Page introuvable »,
  statut 404 et `noindex` posés par Next. Volontairement légère (ni en-tête ni
  footer complets, aucune requête) car Next la pré-rend dans le payload de
  chaque page.
- **2026-10-10 (Product Owner) — 404 illustrée et animée** : remplace le
  contenu de la 404 du 2026-10-05. `src/app/not-found.tsx` reste un Server
  Component (titre « Page introuvable », statut 404 et `noindex` posés par
  Next) et rend la scène cliente `NotFoundScene` : trois chiffres illustrés
  (`public/404/`) animés à l'entrée avec GSAP, léger suivi du pointeur hors
  tactile, message « Cette page s'est égarée. », lien « Retour à l'accueil »
  et bouton « Rejouer ». Le logo, les liens Nos logements / Découvrir /
  Journal et le contact sont retirés. Avec `prefers-reduced-motion`, le
  contenu s'affiche sans animation. Toujours aucune requête.

## Out of Scope

- Refonte visuelle des pages publiques ou privées.
- Suppression physique immédiate de toutes les routes `/guide`.
- Création d'une page marketing publique `/contact`.
- Modification du contenu éditorial des POI ou logements ; voir spec 043.
- Réservation, prix, disponibilités, paiement ou compte Tourist.
- Modification des règles de publication POI de la spec 041.
- Modification visuelle ou fonctionnelle des parcours d'authentification.
- Ajout d'informations Organization non vérifiées.
- Déploiement Vercel, soumission Search Console ou demande de réindexation.

## Open Questions

Aucune question ouverte. Décisions du Product Owner du 2026-08-28 :

- `/guide` et `/sejour` ne sont jamais des supports SEO publics ;
- `/decouvrir` est le namespace canonique exclusif des POI publics ;
- les logements publics utilisent `/logements/{slug}` ;
- les slugs logements deviennent globalement uniques après audit ;
- `/contact` reste privée et non indexable dans cette feature ;
- les QR historiques restent prioritaires et atterrissent sur `/sejour`.
- les quatre routes `/auth/*` existantes restent fonctionnelles, crawlables et
  explicitement non indexables via leur layout commun.

### Amendement approuvé — Retrait de `/concept` (2026-10-01)

Décision Product Owner, spec 031 AC-04-02 : `/concept` n'est plus une page éditoriale indexable ni une entrée du sitemap. L'adresse conserve seulement une redirection permanente vers l'accueil. Aucun lien public ne pointe vers elle.

### Amendement approuvé — Journal (2026-10-01)

Décision Product Owner : nom public « Journal », routes `/journal` et `/journal/[slug]`, migration des références et redirections permanentes des anciennes URL `/blog` (spec 029 AC-07-01 à AC-07-03).

### Amendement approuvé — Organization Google (2026-10-01)

Demande Product Owner : optimiser les données Organization pour Google.
**AC-05-02**, complété : le logo utilise l'asset approuvé HD `mystay-logo-approved@4x.png` (1684 × 444), avec dimensions exactes et URL absolue, afin de respecter le minimum Google de 112 × 112. Un `ContactPoint` expose uniquement l'e-mail public `bonjour@mystay.city` et l'URL du formulaire existant `/confier-mon-logement`. L'identifiant Organization reste stable ; les URL suivent toujours la base du déploiement. Aucun téléphone, adresse, raison sociale ou profil `sameAs` non vérifié n'est ajouté. Aucun changement de données, route ou UI.
Référence : https://developers.google.com/search/docs/appearance/structured-data/organization

### Coordonnée validée — 2026-10-02

Le Product Owner fournit le téléphone public +33 6 07 85 90 58. AC-05-02 : émettre `telephone: +33607859058` sur Organization et son ContactPoint ; afficher le même numéro cliquable dans le footer marketing afin de maintenir la cohérence avec les coordonnées visibles. Aucun avis ou profil social n'est ajouté sans source vérifiée.

## Amendement approuvé — Audit C-06 à C-08 (PO 2026-10-05)

Demande du PO : corriger les défauts systématiques des metadata, de la hiérarchie
Markdown publique et des textes alternatifs UUID. Complète les specs 028/029/031.

- AC-08-01 (US-05) : les titres publics calculés laissent le template racine
  ajouter MyStay une seule fois. Les titres absolus existants restent absolus.
  Un titre éditorial qui contient déjà la marque utilise une valeur absolue
  pour éviter une répétition par le template. Canonical et autres metadata restent
  identiques ; aucun texte éditorial en base n'est modifié.
- AC-08-02 (US-05) : dans les articles publics, Markdown # et ## deviennent H2,
  ### devient H3, niveaux suivants H4..H6. Les descriptions de logement sous
  « Le logement » H2 commencent à H3, puis H4..H6. Les classes conservent le
  rendu visuel. Les autres consommateurs de MarkdownText gardent leur mapping.
- AC-08-03 (US-05) : les photos publiques de logement dont l'alt est vide, un
  UUID (tirets, espaces ou forme compacte), une URL ou un nom de fichier image
  utilisent un repli fondé sur room_label/room_type et le titre du logement ;
  sans pièce connue : « Photo du logement — [titre] ». Les descriptions valides
  sont conservées. Aucun fait visuel n'est inventé, aucune donnée en base réécrite.
- AC-08-04 (US-05) : l'upload logement ne dérive plus l'alt du fichier : en
  l'absence de saisie, catégorie + titre du logement. Les mutations photo
  Owner/Admin et blog rejettent les UUID/noms de fichiers via validation Zod,
  et les alt existants du logement restent corrigeables dans l’éditeur photo,
  avec les erreurs structurées existantes. Les alt d'articles constitués de
  mots-clés ne sont pas automatiquement réécrits sans inspection des images.
- AC-08-05 (US-05, amendement PO du 2026-10-05) : un titre saisi sans espace
  après les dièses (« ##Retour », 2 à 6 dièses en début de ligne) est rendu comme
  un titre par MarkdownText ; un « #mot » isolé reste du texte. La fiche publique
  /decouvrir rend la description en Markdown (titres H2 sous le H1 du lieu), comme
  le guide privé. Aucun texte en base n'est réécrit.

Data model : inchangé. API contract : mêmes routes et DTO ; alt technique invalide
répond 400 VALIDATION_ERROR. UI : niveaux sémantiques corrigés, présentation
conservée, aide de saisie photo descriptive. Tests unitaires de metadata/alt,
intégration du vrai Markdown et tests de validation. Pas de migration, nouvelle
route, génération d'image ou modification du guide privé. Aucune question ouverte.

## Amendement approuvé — Audit C-14 (demande PO 2026-10-05)

- AC-09-01 : le CTA logement utilise « Envie de séjourner dans ce logement ? »,
  indépendant de l'article grammatical de son titre.
- AC-09-02 : chaque article public émet un BreadcrumbList correspondant au fil
  d'Ariane rendu, avec l'URL canonique de l'article pour le dernier élément.
  BlogPosting n'utilise plus l'alt de couverture comme alternativeHeadline.
- AC-09-03 : la validation Admin/Owner réduit les espaces des titres logement
  et libellés géographiques. Les graphies connues Saint-Gervais-les-Bains,
  Saint-Nicolas-de-Véroce, Haute-Savoie et Auvergne-Rhône-Alpes sont normalisées
  depuis leurs variantes sans accents/tirets ; les autres libellés conservent
  leurs accents et reçoivent une initiale majuscule, sans accent inventé.
- AC-09-04 : les slugs signalés deviennent
  `appartement-vue-mont-blanc-6-p` et
  `restaurants-altitude-saint-nicolas-de-veroce`, avec redirections 308 depuis
  leurs anciennes URL Journal/Blog ou logement. La mutation des slugs doit
  être coordonnée avec la mise en ligne des redirections ; aucune autre URL
  n'est renommée automatiquement.
  Durant cette transition, les deux nouvelles URL savent lire les anciens
  enregistrements pour éviter une 404 entre déploiement et mutation des slugs.

Complète 028/029/043 : les corrections orthographiques déterministes des données
publiques sont autorisées. Les surfaces et horaires contradictoires restent
inchangés jusqu'à validation factuelle du PO. Aucun nouveau modèle, route API,
champ ou changement visuel ; erreurs et contrats existants conservés.
Tests : validation unitaire, JSON-LD article en intégration, redirections.

## Correction approuvée — Images en développement NAT64 (PO 2026-10-05)

AC-10-01 : en `NODE_ENV=development`, Next Image charge directement les images
originales (`images.unoptimized = true`) pour éviter le rejet des adresses DNS64
`64:ff9b::/96` par l'optimiseur Next 16.2.6. En production et en test,
`unoptimized = false` : optimisation responsive inchangée. Ne pas activer
`dangerouslyAllowLocalIP`, ne pas modifier le DNS système ni les dépendances.
Modèle, contenu et composants inchangés ; redémarrage du serveur dev requis.

## Amendement approuvé — Vérification ChatGPT Business Hub (PO 2026-12-23)

**US-05 / AC-05-07** — La page d’accueil publique `/` émet une seule balise
meta `business-profile-verification` avec la valeur publique fournie par le
propriétaire pour ChatGPT Business Hub. La balise est propre à l’accueil,
sans modification du titre, du canonical, des aperçus ou du contenu visible.
Validation par test unitaire des métadonnées.

## Amendement approuvé — Aperçu du guide (PO 2026-12-22, option A)

US-03 — Le voyageur reconnaît son logement dans l'aperçu du lien partagé.

- **AC-03-06** — Pour les requêtes GET/HEAD d'aperçu identifiables sur
  `/guide/{ville}?lodging={uuid}` ou `/sejour?lodging={uuid}`, répondre avant
  toute redirection par du HTML 200 Open Graph en français, sans cookie,
  scan, activation du séjour, identifiant privé ou jeton dans le HTML.
  Ne pas remplacer le lien partagé par une URL de réservation. Conserver
  noindex, nofollow, noarchive et no-store. Les navigateurs gardent leur parcours.
  Utiliser le titre public avec « Bienvenue », la ville et la couverture de
  la fiche publiée (028), logement et ville actifs, non supprimés. Si la
  ville demandée diffère ou si la fiche manque, aperçu générique MyStay.
- **AC-03-07** — Ressource publique GET /logements/{lodging-slug}/guide.jpg,
  JPEG 1200 × 630 de la couverture publique (sinon première photo publique),
  sans exposer le chemin de stockage contenant l'identifiant du séjour.
  Vérifier la publication à chaque lecture. Source limitée aux photos de
  logement du stockage public MyStay. Repli visuel MyStay si indisponible.
  Aucun changement de schéma, de page visible ou d'autorisation de séjour.

Validation par tests d'intégration du proxy et du rendu JPEG.
