'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion } from 'framer-motion'
import { Home, Minus, Navigation, Plus } from 'lucide-react'
import { CategoryIcon } from '@/features/city-guide/lib/category-icon'
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/mapbox'
import { getGuidePoiHeroImage } from '@/features/guide-app/lib/poi-image'
import type {
  GuideLodging,
  GuidePoi,
} from '@/features/guide-app/types'
import { useGuideMessages } from '@/features/guide-i18n/components/GuideI18nContext'

// Palette de teintes distinctes ; une couleur par catégorie, assignée par index
// (voir `categoryColorBySlug`) → jamais deux catégories différentes de la même couleur.
const MARKER_PALETTE = [
  'bg-rose-600',
  'bg-orange-600',
  'bg-amber-600',
  'bg-lime-600',
  'bg-emerald-600',
  'bg-teal-600',
  'bg-cyan-600',
  'bg-sky-600',
  'bg-blue-600',
  'bg-indigo-600',
  'bg-violet-600',
  'bg-fuchsia-600',
  'bg-pink-600',
  'bg-red-700',
] as const

/** Position basse de la POI card / du hint : au-dessus de la barre de nav. */
const overlayBottom = 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'

type LngLat = [number, number]

type RouteResult = {
  coords: LngLat[]
  meta: { distance: number; duration: number } | null
}

function segmentDistance(a: LngLat, b: LngLat) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

/** Renvoie le début du tracé jusqu'à `fraction` (0→1) de sa longueur totale. */
function sliceLine(coords: LngLat[], fraction: number): LngLat[] {
  if (coords.length < 2 || fraction >= 1) return coords
  const lengths: number[] = []
  let total = 0
  for (let i = 1; i < coords.length; i++) {
    const d = segmentDistance(coords[i - 1], coords[i])
    lengths.push(d)
    total += d
  }
  const target = total * Math.max(0, fraction)
  const out: LngLat[] = [coords[0]]
  let acc = 0
  for (let i = 1; i < coords.length; i++) {
    const d = lengths[i - 1]
    if (acc + d >= target) {
      const r = d === 0 ? 0 : (target - acc) / d
      const a = coords[i - 1]
      const b = coords[i]
      out.push([a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r])
      break
    }
    acc += d
    out.push(coords[i])
  }
  return out
}

/** Itinéraire piéton Mapbox ; repli sur une ligne directe si indisponible. */
async function fetchRoute(from: LngLat, to: LngLat): Promise<RouteResult> {
  const straight: RouteResult = { coords: [from, to], meta: null }
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token || typeof fetch !== 'function') return straight
  try {
    const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${from[0]},${from[1]};${to[0]},${to[1]}?geometries=geojson&overview=full&access_token=${token}`
    const res = await fetch(url)
    if (!res.ok) throw new Error('directions')
    const data = await res.json()
    const route = data?.routes?.[0]
    const coords = route?.geometry?.coordinates as LngLat[] | undefined
    if (!Array.isArray(coords) || coords.length < 2) throw new Error('empty')
    return {
      coords,
      meta: { distance: route.distance, duration: route.duration },
    }
  } catch {
    return straight
  }
}

export function GuideMapView({
  lodging,
  pois,
  selectedPoiId,
  selectedCategorySlug,
  onFilter,
  onSelectPoi,
  onDeselectPoi,
  onOpenPoi,
}: {
  lodging: GuideLodging
  pois: GuidePoi[]
  selectedPoiId: string | null
  selectedCategorySlug: string | null
  onFilter: (categorySlug: string | null) => void
  onSelectPoi: (poi: GuidePoi) => void
  onDeselectPoi: () => void
  onOpenPoi: (poi: GuidePoi) => void
}) {
  const m = useGuideMessages()
  const mapRef = useRef<MapRef | null>(null)
  const [drawnCoords, setDrawnCoords] = useState<LngLat[] | null>(null)
  const [peeked, setPeeked] = useState(false)
  const hideTimer = useRef(0)
  const selectedPoi =
    pois.find(poi => poi.id === selectedPoiId) ?? null
  const heroImage = selectedPoi
    ? getGuidePoiHeroImage({
        categorySlug: selectedPoi.category.slug,
        photos: selectedPoi.photos,
      })
    : ''

  function scheduleHide() {
    if (typeof window === 'undefined') return
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setPeeked(true), 5000)
  }

  function restoreCard() {
    setPeeked(false)
    scheduleHide()
  }

  function handleMarkerSelect(poi: GuidePoi) {
    // Recliquer le POI déjà sélectionné ne change pas `selectedPoiId` : l'effet ne
    // se relance pas, donc on ré-affiche manuellement la card escamotée.
    if (poi.id === selectedPoiId) {
      restoreCard()
      return
    }
    onSelectPoi(poi)
  }

  // Recadre la carte sur les POIs de la catégorie (les contenir tous à l'écran).
  const categoryReady = useRef(false)
  useEffect(() => {
    if (!categoryReady.current) {
      categoryReady.current = true
      return
    }
    const map = mapRef.current?.getMap?.()
    if (!map?.fitBounds) return
    const list = selectedCategorySlug
      ? pois.filter(poi => poi.category.slug === selectedCategorySlug)
      : pois
    const points: LngLat[] = list.map(poi => [poi.longitude, poi.latitude])
    points.push([lodging.longitude, lodging.latitude])
    if (points.length === 0) return
    let minX = points[0][0]
    let minY = points[0][1]
    let maxX = points[0][0]
    let maxY = points[0][1]
    for (const [x, y] of points) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
    map.easeTo({ pitch: 0, duration: 0 })
    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      {
        padding: { top: 140, bottom: 120, left: 44, right: 44 },
        duration: 700,
        maxZoom: 15,
      },
    )
  }, [selectedCategorySlug, pois, lodging.longitude, lodging.latitude])

  // La card s'escamote sur la droite 5 s après l'ouverture ; reset à chaque POI.
  useEffect(() => {
    setPeeked(false)
    if (typeof window !== 'undefined') window.clearTimeout(hideTimer.current)
    if (!selectedPoiId) return
    scheduleHide()
    return () => {
      if (typeof window !== 'undefined') window.clearTimeout(hideTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPoiId])
  const visiblePois = selectedCategorySlug
    ? pois.filter(poi => poi.category.slug === selectedCategorySlug)
    : pois
  const categories = useMemo(
    () =>
      Array.from(
        new globalThis.Map(
          pois.map(poi => [poi.category.slug, poi.category]),
        ).values(),
      ),
    [pois],
  )
  // Une couleur distincte par catégorie (index dans la palette), stable par rendu.
  const categoryColorBySlug = useMemo(() => {
    const map = new globalThis.Map<string, string>()
    categories.forEach((category, index) => {
      map.set(category.slug, MARKER_PALETTE[index % MARKER_PALETTE.length])
    })
    return map
  }, [categories])

  useEffect(() => {
    if (!selectedPoi) {
      setDrawnCoords(null)
      return
    }

    let cancelled = false
    let raf = 0
    const from: LngLat = [lodging.longitude, lodging.latitude]
    const to: LngLat = [selectedPoi.longitude, selectedPoi.latitude]

    fetchRoute(from, to).then(({ coords }) => {
      if (cancelled) return

      // Cadre la carte sur l'ensemble du trajet (logement + POI + tracé).
      const map = mapRef.current?.getMap?.()
      if (map?.fitBounds) {
        let minX = coords[0][0]
        let minY = coords[0][1]
        let maxX = coords[0][0]
        let maxY = coords[0][1]
        for (const [x, y] of coords) {
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          maxX = Math.max(maxX, x)
          maxY = Math.max(maxY, y)
        }
        map.fitBounds(
          [
            [minX, minY],
            [maxX, maxY],
          ],
          {
            // bottom élevé : garde le tracé ET le repère logement au-dessus de
            // la POI card ; le reste garde le parcours entier dans le cadre.
            padding: { top: 140, bottom: 224, left: 44, right: 44 },
            duration: 700,
            maxZoom: 16,
          },
        )
      }

      const reduce =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduce || typeof requestAnimationFrame !== 'function') {
        setDrawnCoords(coords)
        return
      }

      const start = performance.now()
      const duration = 1000
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - t, 3)
        setDrawnCoords(sliceLine(coords, eased))
        if (t < 1 && !cancelled) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })

    return () => {
      cancelled = true
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    }
  }, [selectedPoi, lodging.longitude, lodging.latitude])

  const routeFeature =
    drawnCoords && drawnCoords.length >= 2
      ? {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates: drawnCoords },
          properties: {},
        }
      : null

  function zoomBy(delta: number) {
    const map = mapRef.current?.getMap?.()
    map?.easeTo({ zoom: (map.getZoom?.() ?? 13) + delta, duration: 300 })
  }

  /** Ajoute les bâtiments 3D une fois le style chargé. */
  function handleMapLoad() {
    const map = mapRef.current?.getMap?.()
    if (!map || map.getLayer('3d-buildings')) return
    const labelLayerId = map
      .getStyle()
      ?.layers?.find(
        layer =>
          layer.type === 'symbol' &&
          (layer.layout as { 'text-field'?: unknown } | undefined)?.['text-field'],
      )?.id
    map.addLayer(
      {
        id: '3d-buildings',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', 'extrude', 'true'],
        type: 'fill-extrusion',
        minzoom: 14,
        paint: {
          'fill-extrusion-color': '#d9d9de',
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14,
            0,
            15.5,
            ['get', 'height'],
          ],
          'fill-extrusion-base': ['get', 'min_height'],
          'fill-extrusion-opacity': 0.9,
        },
      } as Parameters<typeof map.addLayer>[0],
      labelLayerId,
    )
  }

  /** Incline la caméra (tilt 3D) quand l'utilisateur zoome. */
  function handleZoomEnd() {
    const map = mapRef.current?.getMap?.()
    if (!map) return
    const targetPitch = (map.getZoom?.() ?? 0) >= 15 ? 55 : 0
    if (Math.abs((map.getPitch?.() ?? 0) - targetPitch) > 2) {
      map.easeTo({ pitch: targetPitch, duration: 450 })
    }
  }

  return (
    <div
      className="relative h-full min-h-[460px] w-full overflow-hidden bg-slate-100"
      data-testid="guide-map"
      data-selected-poi-id={selectedPoiId ?? ''}
    >
      <Map
        ref={mapRef}
        style={{ width: '100%', height: '100%' }}
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
        initialViewState={{
          latitude: lodging.latitude,
          longitude: lodging.longitude,
          zoom: 12.2,
          pitch: 0,
        }}
        maxPitch={62}
        onClick={onDeselectPoi}
        onLoad={handleMapLoad}
        onZoomEnd={handleZoomEnd}
        mapStyle="mapbox://styles/mapbox/light-v11"
      >
        {routeFeature && (
          <Source id="guide-route" type="geojson" data={routeFeature} lineMetrics>
            <Layer
              id="guide-route-halo"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#db2777',
                'line-width': 11,
                'line-opacity': 0.18,
                'line-blur': 4,
              }}
            />
            <Layer
              id="guide-route-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#db2777',
                'line-width': 4,
                'line-opacity': 0.95,
              }}
            />
          </Source>
        )}
        {/*
          Spec 005 (pin logement pulsant, distinct des POI) — PO 2026-12-11 : halo rose qui pulse
          autour de la maison pour la repérer d'un coup d'œil (pas de clignotement : plus doux et
          accessible ; halo coupé si l'appareil demande moins d'animations). La maison passe
          au-dessus des marqueurs POI (z-10) pour ne jamais être cachée.
        */}
        <Marker
          longitude={lodging.longitude}
          latitude={lodging.latitude}
          anchor="bottom"
          className="z-10"
        >
          <span
            data-testid="guide-lodging-pin"
            className="relative grid h-9 w-9 place-items-center"
            aria-label={m.map.lodgingPosition(lodging.name)}
          >
            <span
              data-testid="guide-lodging-pin-halo"
              aria-hidden="true"
              className="absolute inset-0 animate-ping rounded-full bg-[#DB2777]/60 motion-reduce:hidden"
            />
            <span
              aria-hidden="true"
              className="absolute -inset-1.5 rounded-full bg-[#DB2777]/20"
            />
            <span className="relative grid h-9 w-9 place-items-center rounded-full border-[3px] border-white bg-slate-900 text-white shadow-lg">
              <Home className="h-4 w-4" aria-hidden="true" />
            </span>
          </span>
        </Marker>
        {visiblePois.map(poi => (
          <Marker
            key={poi.id}
            longitude={poi.longitude}
            latitude={poi.latitude}
            anchor="bottom"
            onClick={event => {
              event.originalEvent.stopPropagation()
              handleMarkerSelect(poi)
            }}
          >
            <button
              type="button"
              aria-label={m.map.selectPoi(poi.name)}
              onClick={() => handleMarkerSelect(poi)}
              className={`grid h-8 w-8 place-items-center rounded-full border-[3px] border-white text-white shadow-md transition ${
                categoryColorBySlug.get(poi.category.slug) ?? 'bg-slate-600'
              } ${
                selectedPoiId === poi.id
                  ? 'scale-125 ring-2 ring-slate-900/25'
                  : ''
              }`}
            >
              <CategoryIcon
                iconSlug={poi.category.icon}
                categorySlug={poi.category.slug}
                className="h-3.5 w-3.5"
              />
            </button>
          </Marker>
        ))}
      </Map>

      <div className="absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-white via-white/95 to-transparent px-3 pb-5 pt-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          <MapFilter
            label={m.favorites.all}
            active={selectedCategorySlug === null}
            onClick={() => onFilter(null)}
          />
          {categories.map(category => (
            <MapFilter
              key={category.slug}
              label={category.name}
              active={selectedCategorySlug === category.slug}
              onClick={() => onFilter(category.slug)}
            />
          ))}
        </div>
      </div>

      <div className="absolute right-3 top-[68px] z-10 flex flex-col divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100 bg-white/95 shadow-md backdrop-blur">
        <button
          type="button"
          aria-label={m.map.zoomIn}
          onClick={() => zoomBy(1)}
          className="grid h-8 w-8 place-items-center text-slate-700 active:bg-slate-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={m.map.zoomOut}
          onClick={() => zoomBy(-1)}
          className="grid h-8 w-8 place-items-center text-slate-700 active:bg-slate-50"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <AnimatePresence>
        {selectedPoi && (
          <motion.article
            key={selectedPoi.id}
            initial={{ y: 28, opacity: 0, x: 0 }}
            animate={{ y: 0, opacity: 1, x: peeked ? 'calc(-100% + 20px)' : 0 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 34 }}
            className={`absolute inset-x-3 ${overlayBottom} z-10 overflow-hidden rounded-[22px] border border-white/80 bg-white/95 shadow-[0_16px_44px_rgba(15,23,42,0.24)] backdrop-blur-xl`}
          >
            {peeked && (
              <button
                type="button"
                onClick={restoreCard}
                aria-label={m.map.showCard}
                className="absolute inset-y-0 right-0 z-20 flex w-5 items-center justify-center"
              >
                <span className="h-6 w-1 rounded-full bg-slate-300" />
              </button>
            )}

            {/* Toute la carte est cliquable : bouton transparent en surimpression
                qui ouvre la fiche. Le lien Itinéraire est remonté au-dessus (z-10). */}
            {!peeked && (
              <button
                type="button"
                onClick={() => onOpenPoi(selectedPoi)}
                aria-label={m.map.openCard(selectedPoi.name)}
                className="absolute inset-0 z-[5]"
              />
            )}

            <div
              className={`flex items-stretch gap-3 p-3 ${
                peeked ? 'pointer-events-none select-none' : ''
              }`}
            >
              <span className="relative w-[78px] shrink-0 self-stretch overflow-hidden rounded-[15px] bg-slate-100">
                <Image
                  src={heroImage}
                  alt=""
                  fill
                  sizes="78px"
                  unoptimized={heroImage.startsWith('https://')}
                  className="object-cover"
                />
              </span>

              <div className="min-w-0 flex-1">
                <span className="block text-[8px] font-extrabold uppercase tracking-[0.14em] text-pink-600">
                  {selectedPoi.category.name}
                </span>
                <strong className="mt-1 block truncate text-sm text-slate-900">
                  {selectedPoi.name}
                </strong>

                <span className="mt-1.5 block text-[10px] leading-4 text-slate-500">
                  {selectedPoi.distanceLabel
                    ? selectedPoi.distanceLabel
                    : selectedPoi.address.split(',').map((part, index) => (
                        <span key={index} className="block">
                          {part.trim()}
                        </span>
                      ))}
                </span>

                <div className="mt-2.5 flex items-center gap-2">
                  <a
                    href={selectedPoi.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={event => event.stopPropagation()}
                    className="relative z-10 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-3 text-[9px] font-bold uppercase tracking-[0.12em] shadow-[0_7px_16px_rgba(17,24,39,0.1)]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EF5148] text-white">
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-[#EF5148]">{m.map.directions}</span>
                  </a>
                </div>
              </div>
            </div>
          </motion.article>
        )}
      </AnimatePresence>
    </div>
  )
}

function MapFilter({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-2 text-[8px] font-bold uppercase tracking-wide shadow-sm ${
        active
          ? 'bg-slate-900 text-white'
          : 'border border-slate-100 bg-white text-slate-600'
      }`}
    >
      {label}
    </button>
  )
}
