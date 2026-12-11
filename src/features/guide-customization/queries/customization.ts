import { Prisma } from '@prisma/client'
import { prisma } from '@/shared/lib/prisma'
import type { CategorySummary } from '@/features/city-guide/types'
import type { CategoryWithCount } from '@/features/categories/types'
import { geocodeAddress } from '@/features/geocoding/services/mapbox-client'
import { validateGeocode } from '@/features/geocoding/services/geo-validator'
import {
  countWords,
  filterValidCategoryOrder,
  groupFeaturedPoisByCategory,
  normalizeArrivalInstructions,
  normalizeOwnerNote,
  normalizePracticalBlocks,
  normalizeThingsToKnow,
  OWNER_NOTE_MAX_WORDS,
} from '../lib/validation'
import type {
  NormalizedArrivalInstruction,
  NormalizedPracticalBlock,
  NormalizedThingToKnow,
} from '../lib/validation'
import { parseArrivalFacts, parseArrivalSubsteps } from '@/features/guide-app/lib/arrival-steps'
import type {
  ArrivalInstructionResponse,
  FeaturedPoiInput,
  FeaturedPoiResponse,
  GuideCustomizationErrorCode,
  LodgingCustomizationInput,
  LodgingCustomizationResponse,
  PracticalInfoFields,
} from '../types'
import { GuideCustomizationError, PRACTICAL_INFO_KEYS } from '../types'
import { composeLodgingAddress, splitLodgingAddress } from '../lib/address'
import { EQUIPMENT_TEMPLATE_MEDIA_SELECT, resolveEquipmentMedia } from '@/features/equipment-library/lib/resolve'
import { normalizeUsefulNumbersText } from '@/features/guide-customization/lib/useful-numbers'

// Spec 096 AC-04-01 : équipements renvoyés avec l'icône, la photo et la vidéo de la bibliothèque.
const PRACTICAL_BLOCK_SELECT = {
  id: true, equipment_template_id: true, title: true, body: true, icon: true, photo_url: true, video_url: true, sort_order: true,
  equipment_template: EQUIPMENT_TEMPLATE_MEDIA_SELECT,
} as const

const EMPTY_PRACTICAL_INFO: PracticalInfoFields = {
  cover_photo_url: null,
  presentation_video_url: null,
  lodging_address: null,
  address_number: null,
  address_street: null,
  address_postal_code: null,
  address_city: null,
  wifi_ssid: null,
  wifi_password: null,
  key_box_code: null,
  checkout_instructions: null,
  trash_location: null,
  trash_info: null,
  house_rules: null,
  emergency_contacts: null,
  useful_services: null,
}

const SAVE_CUSTOMIZATION_TRANSACTION_TIMEOUT_MS = 20_000

const ARRIVAL_INSTRUCTION_SELECT = {
  id: true,
  title: true,
  text: true,
  video_url: true,
  photos: true,
  sort_order: true,
  kind: true,
  tip: true,
  substeps: true,
  facts: true,
} satisfies Prisma.LodgingArrivalInstructionSelect

// Spec 099 : cartes « Choses à savoir ».
const THING_TO_KNOW_SELECT = {
  id: true,
  title: true,
  body: true,
  photos: true,
  sort_order: true,
} satisfies Prisma.LodgingThingToKnowSelect

type ArrivalInstructionRow = Prisma.LodgingArrivalInstructionGetPayload<{ select: typeof ARRIVAL_INSTRUCTION_SELECT }>

// Spec 054 AC-05-01 : le JSON stocké est relu de façon tolérante.
function toArrivalInstructionResponse(row: ArrivalInstructionRow): ArrivalInstructionResponse {
  return {
    ...row,
    substeps: parseArrivalSubsteps(row.substeps),
    facts: parseArrivalFacts(row.facts),
  }
}

function pickPracticalInfo(source: Partial<PracticalInfoFields> | null | undefined): PracticalInfoFields {
  if (!source) return { ...EMPTY_PRACTICAL_INFO }
  return PRACTICAL_INFO_KEYS.reduce<PracticalInfoFields>((acc, key) => {
    const value = source[key]
    if (typeof value !== 'string') {
      acc[key] = null
      return acc
    }
    const trimmed = value.trim()
    acc[key] = trimmed.length > 0 ? trimmed : null
    return acc
  }, { ...EMPTY_PRACTICAL_INFO })
}

type CustomizableLodging = {
  id: string
  owner_id: string
  city_id: string
  city: { latitude: number; longitude: number }
}

type StoredLodgingAddressCoordinates = {
  lodging_address: string | null
  lodging_latitude: number | null
  lodging_longitude: number | null
}

type LodgingAddressCoordinates = {
  lodging_latitude: number | null
  lodging_longitude: number | null
}

type PublicCustomization = {
  category_order: string[]
  featured_pois: Array<{
    poi_id: string
    sort_order: number
    category_slug: string
  }>
}

function raise(code: GuideCustomizationErrorCode, message: string): never {
  throw new GuideCustomizationError(code, message)
}

function validateChildItemIds(
  requestedIds: string[],
  existingIds: Set<string>,
): void {
  const uniqueIds = new Set(requestedIds)
  if (uniqueIds.size !== requestedIds.length) {
    raise('INVALID_CHILD_ITEM_ID', 'Un élément du guide est présent plusieurs fois')
  }
  for (const id of uniqueIds) {
    if (!existingIds.has(id)) {
      raise('INVALID_CHILD_ITEM_ID', "Un élément du guide n'appartient pas au logement")
    }
  }
}

async function syncPracticalBlocks(
  tx: Prisma.TransactionClient,
  lodgingId: string,
  blocks: NormalizedPracticalBlock[],
): Promise<void> {
  const existing = await tx.lodgingPracticalBlock.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: { id: true },
  })
  const existingIds = new Set(existing.map(item => item.id))
  const requestedIds = blocks.flatMap(block => (block.id ? [block.id] : []))
  validateChildItemIds(requestedIds, existingIds)

  // Spec 096 AC-03-01 : un nouvel équipement référence un équipement de bibliothèque validé.
  const newTemplateIds = [...new Set(blocks.flatMap(block => (!block.id && block.equipment_template_id ? [block.equipment_template_id] : [])))]
  const templates = newTemplateIds.length > 0
    ? await tx.equipmentTemplate.findMany({
      where: { id: { in: newTemplateIds }, status: 'approved', deleted_at: null },
      select: { id: true, icon: true },
    })
    : []
  const templateIcons = new Map(templates.map(template => [template.id, template.icon]))

  for (const block of blocks) {
    const { id, equipment_template_id: templateId, ...data } = block
    if (id) {
      // AC-03-02 : seuls le nom, le texte et l'ordre changent ; le lien à la bibliothèque est figé.
      await tx.lodgingPracticalBlock.update({ where: { id }, data })
    } else {
      const icon = templateId ? templateIcons.get(templateId) : undefined
      if (!templateId || !icon) {
        throw new GuideCustomizationError('EQUIPMENT_NOT_AVAILABLE', 'Équipement indisponible dans la bibliothèque')
      }
      await tx.lodgingPracticalBlock.create({
        data: { lodging_id: lodgingId, ...data, equipment_template_id: templateId, icon, photo_url: null, video_url: null },
      })
    }
  }

  const removedIds = existing
    .map(item => item.id)
    .filter(id => !requestedIds.includes(id))
  if (removedIds.length > 0) {
    await tx.lodgingPracticalBlock.updateMany({
      where: {
        lodging_id: lodgingId,
        deleted_at: null,
        id: { in: removedIds },
      },
      data: { deleted_at: new Date() },
    })
  }
}

async function syncArrivalInstructions(
  tx: Prisma.TransactionClient,
  lodgingId: string,
  instructions: NormalizedArrivalInstruction[],
): Promise<void> {
  const existing = await tx.lodgingArrivalInstruction.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: { id: true },
  })
  const existingIds = new Set(existing.map(item => item.id))
  const requestedIds = instructions.flatMap(instruction =>
    instruction.id ? [instruction.id] : [],
  )
  validateChildItemIds(requestedIds, existingIds)

  for (const instruction of instructions) {
    const { id, substeps, facts, ...rest } = instruction
    const data = {
      ...rest,
      substeps: substeps as unknown as Prisma.InputJsonValue,
      facts: facts as unknown as Prisma.InputJsonValue,
    }
    if (id) {
      await tx.lodgingArrivalInstruction.update({ where: { id }, data })
    } else {
      await tx.lodgingArrivalInstruction.create({
        data: { lodging_id: lodgingId, ...data },
      })
    }
  }

  const removedIds = existing
    .map(item => item.id)
    .filter(id => !requestedIds.includes(id))
  if (removedIds.length > 0) {
    await tx.lodgingArrivalInstruction.updateMany({
      where: {
        lodging_id: lodgingId,
        deleted_at: null,
        id: { in: removedIds },
      },
      data: { deleted_at: new Date() },
    })
  }
}

async function syncThingsToKnow(
  tx: Prisma.TransactionClient,
  lodgingId: string,
  items: NormalizedThingToKnow[],
): Promise<void> {
  const existing = await tx.lodgingThingToKnow.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: { id: true },
  })
  const existingIds = new Set(existing.map(item => item.id))
  const requestedIds = items.flatMap(item => (item.id ? [item.id] : []))
  validateChildItemIds(requestedIds, existingIds)

  for (const { id, ...data } of items) {
    if (id) {
      await tx.lodgingThingToKnow.update({ where: { id }, data })
    } else {
      await tx.lodgingThingToKnow.create({ data: { lodging_id: lodgingId, ...data } })
    }
  }

  // Spec 099 BR-03 : suppression douce.
  const removedIds = existing.map(item => item.id).filter(id => !requestedIds.includes(id))
  if (removedIds.length > 0) {
    await tx.lodgingThingToKnow.updateMany({
      where: { lodging_id: lodgingId, deleted_at: null, id: { in: removedIds } },
      data: { deleted_at: new Date() },
    })
  }
}

async function resolveLodgingAddressCoordinates(
  address: string | null,
  existing: StoredLodgingAddressCoordinates | null,
  cityCenter: { latitude: number; longitude: number },
): Promise<LodgingAddressCoordinates> {
  if (!address) {
    return { lodging_latitude: null, lodging_longitude: null }
  }

  if (
    existing?.lodging_address === address &&
    typeof existing.lodging_latitude === 'number' &&
    typeof existing.lodging_longitude === 'number'
  ) {
    return {
      lodging_latitude: existing.lodging_latitude,
      lodging_longitude: existing.lodging_longitude,
    }
  }

  try {
    const result = await geocodeAddress(address, {
      latitude: cityCenter.latitude,
      longitude: cityCenter.longitude,
    })
    if (!result) {
      return { lodging_latitude: null, lodging_longitude: null }
    }

    const validation = validateGeocode(result, cityCenter)
    if (!validation.valid) {
      return { lodging_latitude: null, lodging_longitude: null }
    }

    return {
      lodging_latitude: result.latitude,
      lodging_longitude: result.longitude,
    }
  } catch {
    return { lodging_latitude: null, lodging_longitude: null }
  }
}

async function getOwnedLodgingOrThrow(ownerId: string, lodgingId: string): Promise<CustomizableLodging> {
  const lodging = await prisma.lodging.findFirst({
    where: { id: lodgingId, deleted_at: null },
    select: {
      id: true,
      owner_id: true,
      city_id: true,
      city: { select: { latitude: true, longitude: true } },
    },
  })

  if (!lodging) raise('NOT_FOUND', 'Logement introuvable')
  if (lodging.owner_id !== ownerId) raise('FORBIDDEN', 'Ce logement appartient a un autre hebergeur')
  return lodging
}

function applyCategoryOrder<T extends { slug: string; sort_order: number }>(
  categories: T[],
  categoryOrder: string[],
): T[] {
  if (categoryOrder.length === 0) return categories

  const rank = new Map(categoryOrder.map((slug, index) => [slug, index]))
  return [...categories].sort((a, b) => {
    const rankA = rank.get(a.slug)
    const rankB = rank.get(b.slug)
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB
    if (rankA !== undefined) return -1
    if (rankB !== undefined) return 1
    return a.sort_order - b.sort_order
  })
}

type FeaturedPublicPoi = PublicCustomization['featured_pois'][number]

export function applyCustomizationToCategorySummaries(
  categories: CategorySummary[],
  categoryOrder: string[],
  _featuredPois?: FeaturedPublicPoi[],
): CategorySummary[] {
  return applyCategoryOrder(categories, categoryOrder)
}

export function applyCustomizationToCategories(
  categories: CategoryWithCount[],
  categoryOrder: string[],
  _featuredPois?: FeaturedPublicPoi[],
): CategoryWithCount[] {
  return applyCategoryOrder(categories, categoryOrder)
}

export async function getPublicCustomization(
  cityId: string,
  lodgingId?: string,
): Promise<PublicCustomization | null> {
  if (!lodgingId) return null

  const lodging = await prisma.lodging.findFirst({
    where: {
      id: lodgingId,
      city_id: cityId,
      deleted_at: null,
      is_active: true,
    },
    select: {
      id: true,
    },
  })

  if (!lodging) return null

  const [customization, featuredPois] = await Promise.all([
    prisma.lodgingCustomization.findFirst({
      where: { lodging_id: lodging.id, deleted_at: null },
      select: { category_order: true },
    }),
    prisma.lodgingFeaturedPoi.findMany({
      where: { lodging_id: lodging.id, deleted_at: null },
      select: {
        poi_id: true,
        sort_order: true,
        poi: { select: { category: { select: { slug: true } } } },
      },
    }),
  ])

  return {
    category_order: customization?.category_order ?? [],
    featured_pois: featuredPois.map(featuredPoi => ({
      poi_id: featuredPoi.poi_id,
      sort_order: featuredPoi.sort_order,
      category_slug: featuredPoi.poi.category.slug,
    })),
  }
}

export async function getLodgingCustomization(
  ownerId: string,
  lodgingId: string,
): Promise<LodgingCustomizationResponse> {
  await getOwnedLodgingOrThrow(ownerId, lodgingId)

  const customization = await prisma.lodgingCustomization.findFirst({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: {
      category_order: true,
      cover_photo_url: true,
      presentation_video_url: true,
      lodging_address: true,
      address_number: true,
      address_street: true,
      address_postal_code: true,
      address_city: true,
      wifi_ssid: true,
      wifi_password: true,
      key_box_code: true,
      checkout_instructions: true,
      trash_location: true,
      trash_info: true,
      house_rules: true,
      emergency_contacts: true,
      useful_services: true,
    },
  })

  // 2026-10-17 : un coup de cœur dont le POI a été supprimé ou désactivé n'est plus renvoyé au
  // formulaire — sinon chaque enregistrement le renvoyait et échouait (400 INVALID_FEATURED_POI).
  // Le lien est archivé au prochain enregistrement.
  const featuredPois = await prisma.lodgingFeaturedPoi.findMany({
    where: { lodging_id: lodgingId, deleted_at: null, poi: { deleted_at: null, is_active: true } },
    orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
    select: {
      poi_id: true,
      owner_note: true,
      sort_order: true,
      poi: { select: { category_id: true } },
    },
  })

  const practicalBlocks = (await prisma.lodgingPracticalBlock.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: PRACTICAL_BLOCK_SELECT,
  })).map(resolveEquipmentMedia)

  const arrivalInstructions = await prisma.lodgingArrivalInstruction.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: ARRIVAL_INSTRUCTION_SELECT,
  })

  const thingsToKnow = await prisma.lodgingThingToKnow.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: THING_TO_KNOW_SELECT,
  })

  return {
    lodging_id: lodgingId,
    category_order: customization?.category_order ?? [],
    featured_pois: featuredPois.map(featuredPoi => ({
      poi_id: featuredPoi.poi_id,
      category_id: featuredPoi.poi.category_id,
      owner_note: featuredPoi.owner_note,
      sort_order: featuredPoi.sort_order,
    })),
    ignored_category_slugs: [],
    practical_blocks: practicalBlocks,
    arrival_instructions: arrivalInstructions.map(toArrivalInstructionResponse),
    things_to_know: thingsToKnow,
    ...withAddressParts(pickPracticalInfo(customization)),
  }
}

/** Spec 080 AC-01-03 : sans parties enregistrées, l'ancienne adresse libre est découpée. */
function withAddressParts(info: PracticalInfoFields): PracticalInfoFields {
  if (info.address_number || info.address_street || info.address_postal_code || info.address_city) return info
  const parts = splitLodgingAddress(info.lodging_address)
  return { ...info, address_number: parts.number, address_street: parts.street, address_postal_code: parts.postal_code, address_city: parts.city }
}

const ADDRESS_KEYS = ['lodging_address', 'address_number', 'address_street', 'address_postal_code', 'address_city'] as const

function withoutAddress(info: PracticalInfoFields): Omit<PracticalInfoFields, (typeof ADDRESS_KEYS)[number]> {
  const rest: Partial<PracticalInfoFields> = { ...info }
  for (const key of ADDRESS_KEYS) delete rest[key]
  return rest as Omit<PracticalInfoFields, (typeof ADDRESS_KEYS)[number]>
}

export type LodgingAddressParts = {
  address_number: string | null
  address_street: string | null
  address_postal_code: string | null
  address_city: string | null
}

/**
 * Spec 080 AC-03-02 : adresse privée du logement, saisie dans la section Caractéristiques
 * de la page Logement puis reprise par le Guide. Recomposition et géocodage inchangés.
 */
export async function saveLodgingAddress(
  ownerId: string,
  lodgingId: string,
  parts: LodgingAddressParts,
): Promise<LodgingAddressParts & { lodging_address: string | null }> {
  return writeLodgingAddress(await getOwnedLodgingOrThrow(ownerId, lodgingId), parts)
}

/** Spec 080 AC-03-03 : même enregistrement par l'admin, pour n'importe quel logement. */
export async function saveLodgingAddressAsAdmin(
  lodgingId: string,
  parts: LodgingAddressParts,
): Promise<LodgingAddressParts & { lodging_address: string | null }> {
  const lodging = await prisma.lodging.findFirst({
    where: { id: lodgingId, deleted_at: null },
    select: { id: true, owner_id: true, city_id: true, city: { select: { latitude: true, longitude: true } } },
  })
  if (!lodging) raise('NOT_FOUND', 'Logement introuvable')
  return writeLodgingAddress(lodging, parts)
}

async function writeLodgingAddress(
  lodging: CustomizableLodging,
  parts: LodgingAddressParts,
): Promise<LodgingAddressParts & { lodging_address: string | null }> {
  const lodgingId = lodging.id
  const clean = (value: string | null) => value?.trim() || null
  const saved = {
    address_number: clean(parts.address_number),
    address_street: clean(parts.address_street),
    address_postal_code: clean(parts.address_postal_code),
    address_city: clean(parts.address_city),
  }
  const lodging_address = composeLodgingAddress({
    number: saved.address_number,
    street: saved.address_street,
    postal_code: saved.address_postal_code,
    city: saved.address_city,
  })
  const existing = await prisma.lodgingCustomization.findFirst({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: { lodging_address: true, lodging_latitude: true, lodging_longitude: true },
  })
  const coordinates = await resolveLodgingAddressCoordinates(lodging_address, existing, lodging.city)
  await prisma.lodgingCustomization.upsert({
    where: { lodging_id: lodgingId },
    update: { ...saved, lodging_address, ...coordinates, deleted_at: null },
    create: { lodging_id: lodgingId, category_order: [], ...saved, lodging_address, ...coordinates },
  })
  return { ...saved, lodging_address }
}

/** Spec 080 AC-03-02 : parties de l'adresse pour la page Logement (ancienne adresse libre découpée). */
export async function getLodgingAddressParts(lodgingId: string): Promise<LodgingAddressParts & { lodging_address: string | null }> {
  const customization = await prisma.lodgingCustomization.findFirst({
    where: { lodging_id: lodgingId, deleted_at: null },
    select: { lodging_address: true, address_number: true, address_street: true, address_postal_code: true, address_city: true },
  })
  const info = withAddressParts({ ...EMPTY_PRACTICAL_INFO, ...customization })
  return {
    address_number: info.address_number,
    address_street: info.address_street,
    address_postal_code: info.address_postal_code,
    address_city: info.address_city,
    lodging_address: info.lodging_address?.trim() || null,
  }
}

export async function saveLodgingCustomization(
  ownerId: string,
  lodgingId: string,
  input: LodgingCustomizationInput,
): Promise<LodgingCustomizationResponse> {
  const lodging = await getOwnedLodgingOrThrow(ownerId, lodgingId)

  const [validCategories] = await Promise.all([
    prisma.category.findMany({
      where: { deleted_at: null, is_active: true },
      orderBy: { sort_order: 'asc' },
      select: {
        slug: true,
        _count: {
          select: {
            pois: {
              where: {
                city_id: lodging.city_id,
                deleted_at: null,
                is_active: true,
              },
            },
          },
        },
      },
    }),
  ])

  const validCategorySlugs = new Set(
    validCategories
      .filter(category => category._count.pois > 0)
      .map(category => category.slug),
  )
  const categoryOrderResult = filterValidCategoryOrder(input.category_order, validCategorySlugs)
  const featuredPois = await validateFeaturedPois(lodging, input.featured_pois)
  // Spec 080 AC-03-01 : l'adresse ne se saisit plus dans le Guide (page Logement, section
  // Caractéristiques). Le Guide n'écrit donc ni l'adresse ni ses coordonnées.
  const practicalInfo = withoutAddress(pickPracticalInfo(input))
  // Spec 096 : numéros utiles enregistrés au format international.
  practicalInfo.useful_services = normalizeUsefulNumbersText(practicalInfo.useful_services)
  const practicalBlocks = normalizePracticalBlocks(input.practical_blocks)
  const arrivalInstructions = normalizeArrivalInstructions(input.arrival_instructions)
  const thingsToKnow = normalizeThingsToKnow(input.things_to_know)

  await prisma.$transaction(async tx => {
    await tx.lodgingCustomization.upsert({
      where: { lodging_id: lodgingId },
      update: {
        category_order: categoryOrderResult.category_order,
        deleted_at: null,
        ...practicalInfo,
      },
      create: {
        lodging_id: lodgingId,
        category_order: categoryOrderResult.category_order,
        ...practicalInfo,
      },
    })

    await tx.lodgingFeaturedPoi.updateMany({
      where: { lodging_id: lodgingId, deleted_at: null },
      data: { deleted_at: new Date() },
    })

    for (const featuredPoi of featuredPois) {
      await tx.lodgingFeaturedPoi.upsert({
        where: { lodging_id_poi_id: { lodging_id: lodgingId, poi_id: featuredPoi.poi_id } },
        update: {
          owner_note: featuredPoi.owner_note,
          sort_order: featuredPoi.sort_order,
          deleted_at: null,
        },
        create: {
          lodging_id: lodgingId,
          poi_id: featuredPoi.poi_id,
          owner_note: featuredPoi.owner_note,
          sort_order: featuredPoi.sort_order,
        },
      })
    }

    await syncPracticalBlocks(tx, lodgingId, practicalBlocks)
    await syncArrivalInstructions(tx, lodgingId, arrivalInstructions)
    await syncThingsToKnow(tx, lodgingId, thingsToKnow)
  }, { timeout: SAVE_CUSTOMIZATION_TRANSACTION_TIMEOUT_MS })

  // Spec 096 AC-03-03 : les enregistrements de l'Owner n'alimentent plus la bibliothèque.
  const savedBlocks = (await prisma.lodgingPracticalBlock.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: PRACTICAL_BLOCK_SELECT,
  })).map(resolveEquipmentMedia)

  const savedInstructions = await prisma.lodgingArrivalInstruction.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: ARRIVAL_INSTRUCTION_SELECT,
  })

  const savedThingsToKnow = await prisma.lodgingThingToKnow.findMany({
    where: { lodging_id: lodgingId, deleted_at: null },
    orderBy: { sort_order: 'asc' },
    select: THING_TO_KNOW_SELECT,
  })

  return {
    lodging_id: lodgingId,
    category_order: categoryOrderResult.category_order,
    featured_pois: featuredPois,
    ignored_category_slugs: categoryOrderResult.ignored_category_slugs,
    practical_blocks: savedBlocks,
    arrival_instructions: savedInstructions.map(toArrivalInstructionResponse),
    things_to_know: savedThingsToKnow,
    ...practicalInfo,
    // Adresse en lecture seule côté Guide (spec 080 AC-03-01) : relue telle qu'enregistrée.
    ...(await getLodgingAddressParts(lodgingId)),
  }
}

const FEATURED_POI_LIMIT_PER_OTHER_CITY = 5

export async function validateFeaturedPois(
  lodging: CustomizableLodging,
  featuredPois: FeaturedPoiInput[],
): Promise<FeaturedPoiResponse[]> {
  if (featuredPois.length === 0) return []

  const requestedByPoiId = new Map<string, FeaturedPoiInput>()
  for (const featuredPoi of featuredPois) {
    requestedByPoiId.set(featuredPoi.poi_id, featuredPoi)
  }

  const rows = await prisma.pointOfInterest.findMany({
    where: { id: { in: [...requestedByPoiId.keys()] } },
    select: {
      id: true,
      city_id: true,
      category_id: true,
      is_active: true,
      deleted_at: true,
    },
  })

  const validRows = new Map(rows.map(row => [row.id, row]))
  const validated = [] as Array<{
    poi_id: string
    category_id: string
    owner_note: string | null
    sort_order: number
    city_id: string
  }>

  for (const [poiId, requested] of requestedByPoiId.entries()) {
    const row = validRows.get(poiId)
    if (!row || row.deleted_at !== null || !row.is_active) {
      raise('INVALID_FEATURED_POI', 'Le POI demandé est indisponible')
    }

    const ownerNote = normalizeOwnerNote(requested.owner_note)
    if (ownerNote !== null && countWords(ownerNote) > OWNER_NOTE_MAX_WORDS) {
      raise('INVALID_FEATURED_POI', 'Le commentaire Owner depasse 300 mots')
    }

    validated.push({
      poi_id: row.id,
      category_id: row.category_id,
      owner_note: ownerNote,
      sort_order: requested.sort_order,
      city_id: row.city_id,
    })
  }

  if (validated.length === 0) return []

  // Bucket local → max 10 par catégorie (spec 012 BR-03, PO 2026-12-11).
  const localForLimit = validated
    .filter(item => item.city_id === lodging.city_id)
    .map(({ city_id: _city_id, ...rest }) => rest)
  try {
    groupFeaturedPoisByCategory(localForLimit)
  } catch {
    raise('FEATURED_POI_LIMIT_EXCEEDED', 'Maximum 10 POI mis en avant par categorie')
  }

  // Bucket ailleurs → max 5 par ville (toutes catégories confondues).
  const otherCityCount = new Map<string, number>()
  for (const item of validated) {
    if (item.city_id === lodging.city_id) continue
    const next = (otherCityCount.get(item.city_id) ?? 0) + 1
    otherCityCount.set(item.city_id, next)
    if (next > FEATURED_POI_LIMIT_PER_OTHER_CITY) {
      raise('FEATURED_POI_LIMIT_EXCEEDED', 'Maximum 5 POI recommandes par ville')
    }
  }

  return validated
    .map(({ city_id: _city_id, ...rest }) => rest)
    .sort((a, b) => a.sort_order - b.sort_order)
}
