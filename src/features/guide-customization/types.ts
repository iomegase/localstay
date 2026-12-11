import type { ArrivalFact, ArrivalStepKind, ArrivalSubstep } from '@/features/guide-app/lib/arrival-steps'

export interface FeaturedPoiInput {
  poi_id: string
  owner_note?: string | null
  sort_order: number
}

export interface FeaturedPoiResponse {
  poi_id: string
  category_id: string
  owner_note: string | null
  sort_order: number
}

export interface OtherCityPoiSelection {
  poi_id: string
  name: string
  category_name: string
  city_slug: string
  city_name: string
  owner_note: string | null
}

export interface PracticalBlockInput {
  id?: string
  /** Spec 096 : équipement de la bibliothèque (obligatoire pour un nouvel équipement). */
  equipment_template_id?: string | null
  title: string
  body: string | null
  icon: string
  photo_url: string | null
  video_url: string | null
  sort_order: number
}

export interface PracticalBlockResponse {
  id: string
  /** Spec 096 : icon / photo_url / video_url sont ceux de la bibliothèque quand l'équipement y est lié. */
  equipment_template_id: string | null
  title: string
  body: string | null
  icon: string
  photo_url: string | null
  video_url: string | null
  sort_order: number
}

export interface ArrivalInstructionInput {
  id?: string
  title?: string | null
  text: string
  video_url: string | null
  photos: string[]
  sort_order: number
  kind?: ArrivalStepKind
  tip?: string | null
  substeps?: ArrivalSubstep[]
  facts?: ArrivalFact[]
}

export interface ArrivalInstructionResponse {
  id: string
  title: string | null
  text: string
  video_url: string | null
  photos: string[]
  sort_order: number
  kind: ArrivalStepKind
  tip: string | null
  substeps: ArrivalSubstep[]
  facts: ArrivalFact[]
}

/** Spec 099 : carte « Choses à savoir » du guide logement. */
export interface ThingToKnowInput {
  id?: string
  title: string
  body: string | null
  photos: string[]
  sort_order: number
}

export interface ThingToKnowResponse {
  id: string
  title: string
  body: string | null
  photos: string[]
  sort_order: number
}

export interface PracticalInfoFields {
  cover_photo_url: string | null
  presentation_video_url: string | null
  lodging_address: string | null
  /** Spec 080 : adresse structurée (lodging_address en est la recomposition). */
  address_number: string | null
  address_street: string | null
  address_postal_code: string | null
  address_city: string | null
  wifi_ssid: string | null
  wifi_password: string | null
  key_box_code: string | null
  checkout_instructions: string | null
  trash_location: string | null
  /** Spec 077 AC-03-04 (PO 2026-12-11) : infos libres sur le point de tri. */
  trash_info: string | null
  house_rules: string | null
  emergency_contacts: string | null
  useful_services: string | null
}

export const PRACTICAL_INFO_KEYS = [
  'cover_photo_url',
  'presentation_video_url',
  'lodging_address',
  'address_number',
  'address_street',
  'address_postal_code',
  'address_city',
  'wifi_ssid',
  'wifi_password',
  'key_box_code',
  'checkout_instructions',
  'trash_location',
  'trash_info',
  'house_rules',
  'emergency_contacts',
  'useful_services',
] as const satisfies ReadonlyArray<keyof PracticalInfoFields>

export type PracticalInfoInput = Partial<PracticalInfoFields>

export interface LodgingCustomizationInput extends PracticalInfoInput {
  category_order: string[]
  featured_pois: FeaturedPoiInput[]
  practical_blocks?: PracticalBlockInput[]
  arrival_instructions?: ArrivalInstructionInput[]
  things_to_know?: ThingToKnowInput[]
}

export interface LodgingCustomizationResponse extends PracticalInfoFields {
  lodging_id: string
  category_order: string[]
  featured_pois: FeaturedPoiResponse[]
  ignored_category_slugs: string[]
  practical_blocks: PracticalBlockResponse[]
  arrival_instructions: ArrivalInstructionResponse[]
  things_to_know: ThingToKnowResponse[]
}

export type GuideCustomizationErrorCode =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'FEATURED_POI_LIMIT_EXCEEDED'
  | 'INVALID_FEATURED_POI'
  | 'INVALID_CHILD_ITEM_ID'
  | 'EQUIPMENT_NOT_AVAILABLE'

export class GuideCustomizationError extends Error {
  constructor(readonly code: GuideCustomizationErrorCode, message: string) {
    super(message)
    this.name = 'GuideCustomizationError'
  }
}
