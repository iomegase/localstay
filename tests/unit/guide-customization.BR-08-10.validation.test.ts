import {
  filterValidCategoryOrder,
  groupFeaturedPoisByCategory,
  isPoiWithinGuideScope,
} from '@/features/guide-customization/lib/validation'

describe('guide customization validation — 012', () => {
  it('BR-10: isolates unknown or inactive category slugs and keeps valid order', () => {
    const result = filterValidCategoryOrder(
      ['restaurants', 'ghost', 'activities', 'inactive'],
      new Set(['restaurants', 'activities']),
    )

    expect(result.category_order).toEqual(['restaurants', 'activities'])
    expect(result.ignored_category_slugs).toEqual(['ghost', 'inactive'])
  })

  it('BR-08/09: accepts active nearby POIs and rejects out-of-scope POIs', () => {
    expect(isPoiWithinGuideScope({
      city_id: 'city-1',
      lodging_city_id: 'city-1',
      is_active: true,
      deleted_at: null,
      geocode_status: 'success',
      distance_km: 29.9,
    })).toBe(true)

    expect(isPoiWithinGuideScope({
      city_id: 'city-1',
      lodging_city_id: 'city-1',
      is_active: true,
      deleted_at: null,
      geocode_status: 'rejected',
      distance_km: 31,
    })).toBe(false)
  })

  // Spec 012 BR-03 (amendement PO 2026-12-11) : 10 par catégorie (5 auparavant).
  const restaurants = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ poi_id: String(i + 1), category_id: 'restaurants', sort_order: i }))

  it('BR-03: accepts up to 10 featured POIs per category', () => {
    expect(() => groupFeaturedPoisByCategory(restaurants(10))).not.toThrow()
  })

  it('BR-03: enforces maximum 10 featured POIs per category', () => {
    expect(() => groupFeaturedPoisByCategory(restaurants(11))).toThrow('FEATURED_POI_LIMIT_EXCEEDED')
  })
})
