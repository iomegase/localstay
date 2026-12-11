import type { DescriptionSource } from '@/shared/lib/description-sources'
import type { OpenPhotoCreditGroup } from '@/shared/lib/open-photo-credits'
import type { PoiHours } from '@/features/categories/types'
import type { ArrivalFact, ArrivalStepKind, ArrivalSubstep } from '@/features/guide-app/lib/arrival-steps'

export type GuideMode = 'private' | 'demo'

export type GuideView =
  | 'home'
  | 'lodging'
  | 'arrival'
  | 'departure'
  | 'rules'
  | 'favorites'
  | 'map'
  | 'poi'
  | 'lodgings'
  | 'blog'
  | 'lodging-detail'
  | 'blog-detail'
  | 'contact'
  | 'help'
  | 'transport'

/** Carte logement affichée dans l'app (données injectées, aucun lien sortant). */
export type GuideLodgingCard = {
  id: string
  /** Clés de fetch du détail (API interne) — jamais rendues en lien sortant. */
  slug: string
  citySlug: string
  title: string
  cityName: string
  propertyType: string
  coverPhotoUrl: string | null
  shortDescription: string
  maxGuests: number
  bedroomCount: number | null
  surfaceM2: number | null
  publicAreaLabel: string | null
  amenities: string[]
}

/** Article de blog affiché dans l'app (données injectées, aucun lien sortant). */
export type GuideBlogPost = {
  id: string
  /** Clé de fetch du détail (API interne) — jamais rendue en lien sortant. */
  slug: string
  title: string
  excerpt: string | null
  categoryLabel: string | null
  coverUrl: string | null
  cityName: string | null
}

/** Détail complet d'un article, chargé à la demande via l'API interne. */
export type GuideBlogDetail = {
  title: string
  categoryLabel: string | null
  cityName: string | null
  coverUrl: string | null
  contentMarkdown: string
}

/** Détail complet d'un logement, chargé à la demande via l'API interne. */
export type GuideLodgingDetail = {
  title: string
  cityName: string
  propertyType: string
  description: string
  maxGuests: number
  bedroomCount: number | null
  bathroomCount: number | null
  surfaceM2: number | null
  photos: Array<{
    url: string
    alt: string
    roomType?: string | null
    roomLabel?: string | null
  }>
  amenitiesIncluded: string[]
  amenitiesOnRequest: string[]
}

export type GuideRouteMap = Partial<
  Record<Exclude<GuideView, 'poi'>, string>
>

export type GuidePoiCategory = {
  slug: string
  name: string
  icon: string
  color: string
}

export type GuideTrailSummary = {
  difficulty: 'easy' | 'medium' | 'hard' | 'expert' | 'unknown'
  estimatedDurationMinutes: number | null
  distanceKm: number | null
  elevationGainM: number | null
  startLabel: string | null
  trackingEnabled: boolean
  geometry?: unknown
  startLatitude?: number | null
  startLongitude?: number | null
  reliability?: 'reliable' | 'indicative'
}

export type GuidePoi = {
  /** Spec 101 AC-02-05 : crédits des photos Wikimedia Commons affichées. */
  openPhotoCredits?: OpenPhotoCreditGroup[]
  /** Spec 094 AC-06 : pages ayant servi à rédiger la description. */
  descriptionSources?: DescriptionSource[]
  /** Spec 103 : identifiant pour `/api/places/photos` (lieu sans photo MyStay, rattaché à Google). */
  googlePhotosRef?: string
  id: string
  name: string
  slug: string
  citySlug?: string
  category: GuidePoiCategory
  description: string
  shortDescription: string
  photos: string[]
  latitude: number
  longitude: number
  address: string
  distanceLabel?: string
  /** Spec 057 — icône du libellé de distance (marche, voiture, vol d'oiseau). */
  distanceMode?: 'walking' | 'driving' | 'crow'
  durationLabel?: string
  recommended?: boolean
  familyFriendly?: boolean
  nearby?: boolean
  /** Statut d'ouverture instantané, quand le lieu a des horaires (sinon absent). */
  isOpenNow?: boolean
  website?: string
  phone?: string
  directionsUrl: string
  rating?: number
  /** Nombre d'avis affiché à côté de la note. */
  reviewCount?: number
  /** Horaires d'ouverture par jour (0 = dimanche). */
  hours?: PoiHours
  /** Mot de l'hôte pour ce POI (recommandation éditoriale). */
  ownerNote?: string
  trail?: GuideTrailSummary
}

export type GuidePracticalCard = {
  id: string
  title: string
  description: string
  icon: string
  /** Numéro de téléphone à appeler (bouton d'appel sur la card). */
  phone?: string
  /** Photo (URL) présentée en vignette → modal. */
  photoUrl?: string
  /** Vidéo YouTube présentée en vignette → modal. */
  videoUrl?: string
}

export type GuideUsefulNumber = {
  label: string
  number: string
}

export type GuideArrivalInstruction = {
  title?: string | null
  text: string
  videoUrl: string | null
  photos: string[]
  /** Spec 054 — étape typée (onglet du parcours d'arrivée). */
  kind: ArrivalStepKind
  tip: string | null
  substeps: ArrivalSubstep[]
  facts: ArrivalFact[]
}

/** Spec 099 — carte « Choses à savoir » saisie par l'Owner. */
export type GuideThingToKnow = {
  id: string
  title: string
  description: string
  photos: string[]
}

/** Spec 054 AC-01-02 — stats affichées sous le hero quand elles sont connues. */
export type GuideLodgingStats = {
  guests: number | null
  bedrooms: number | null
  surfaceM2: number | null
}

export type GuideLodging = {
  id: string
  name: string
  city: string
  tagline: string
  coverImage: string
  /** Galerie photo du logement (carrousel). */
  gallery: string[]
  latitude: number
  longitude: number
  addressLabel: string
  checkIn: string
  checkOut: string
  wifiName: string
  wifiPassword: string
  /** Vidéo YouTube de présentation configurée par l'Owner. */
  presentationVideoUrl?: string
  /** Spec 044 BR-09 — format réel de la vidéo ; absent ⇒ portrait. */
  presentationVideoOrientation?: 'portrait' | 'landscape'
  arrivalInstructions: GuideArrivalInstruction[]
  departureInstructions: string[]
  houseRules: string[]
  practicalCards: GuidePracticalCard[]
  /** Spec 099 — absent dans la démo publique (BR-04). */
  thingsToKnow?: GuideThingToKnow[]
  usefulNumbers: GuideUsefulNumber[]
  /** Localisation du point de tri (spec 077 : les bacs ne sont plus proposés). */
  trashLocation: string | null
  /** Spec 077 AC-03-04 (PO 2026-12-11) : infos libres sur le point de tri. */
  trashInfo: string | null
  /** Spec 054 AC-02-03 — code de boîte à clés (guide privé uniquement, BR-03). */
  keyBoxCode: string | null
  stats: GuideLodgingStats
  /** Spec 055 — coordonnées issues de l'adresse géocodée (pas le centre-ville). */
  locationPrecise: boolean
  /** Spec 055 — ville desservie par les navettes Facilibus. */
  facilibus: boolean
  transportCards: GuideTransportCard[]
}

/** Carte « Se déplacer » saisie par l'admin pour la ville (spec 055 AC-03-01). */
export type GuideTransportCard = {
  id: string
  title: string
  tag: string | null
  body: string
  details?: string | null
  image_url?: string | null
  external_url?: string | null
  cta_label?: string | null
  poi_id?: string | null
  service_key?: string | null
  is_free?: boolean
}

export type PrivateGuideData = {
  lodging: GuideLodging
  pois: GuidePoi[]
  transportPois?: GuidePoi[]
}
