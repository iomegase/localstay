/** @jest-environment jsdom */

import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { GuideMapView } from '@/features/guide-app/components/GuideMapView'
import { demoLodging } from '@/features/guide-demo/demo-guide-data'
import { demoPois } from '@/features/guide-demo/demo-pois'

jest.mock('react-map-gl/mapbox', () => {
  const MockMap = React.forwardRef<
    { flyTo: jest.Mock },
    { children: React.ReactNode; onClick?: () => void }
  >(({ children, onClick }, ref) => {
    React.useImperativeHandle(ref, () => ({ flyTo: jest.fn() }))
    return (
      <div data-testid="mapbox-map" onClick={onClick}>
        {children}
      </div>
    )
  })
  MockMap.displayName = 'MockMap'

  return {
    __esModule: true,
    default: MockMap,
    Marker: ({
      children,
      onClick,
    }: {
      children: React.ReactNode
      onClick?: (event: {
        originalEvent: { stopPropagation: () => void }
      }) => void
    }) => (
      <div
        data-testid="mapbox-marker"
        onClick={event => {
          event.stopPropagation()
          onClick?.({ originalEvent: { stopPropagation: jest.fn() } })
        }}
      >
        {children}
      </div>
    ),
    NavigationControl: () => <div data-testid="mapbox-navigation" />,
    Source: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="mapbox-source">{children}</div>
    ),
    Layer: () => <div data-testid="mapbox-layer" />,
  }
})

describe('private GuideMapView marker and preview regressions', () => {
  it('renders the lodging marker and every POI marker from the guide data', () => {
    render(
      <GuideMapView
        lodging={demoLodging}
        pois={demoPois}
        selectedPoiId={null}
        selectedCategorySlug={null}
        onFilter={jest.fn()}
        onSelectPoi={jest.fn()}
        onDeselectPoi={jest.fn()}
        onOpenPoi={jest.fn()}
      />,
    )

    expect(
      screen.getByLabelText(`Position du logement ${demoLodging.name}`),
    ).toBeInTheDocument()
    // Spec 005 (pin logement pulsant) — PO 2026-12-11 : halo rose qui pulse, coupé si moins d'animations.
    const halo = screen.getByTestId('guide-lodging-pin-halo')
    expect(halo).toHaveClass('animate-ping', 'motion-reduce:hidden', 'bg-[#DB2777]/60')
    expect(halo).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByTestId('guide-lodging-pin').querySelector('svg.lucide-house, svg.lucide-home')).not.toBeNull()
    expect(
      screen.getAllByRole('button', { name: /sélectionner /i }),
    ).toHaveLength(demoPois.length)
  })

  it('selects a POI marker and opens its preview sheet action', () => {
    const porcherey = demoPois.find(poi => poi.slug === 'alpage-de-porcherey')
    expect(porcherey).toBeDefined()
    const onSelectPoi = jest.fn()
    const onOpenPoi = jest.fn()

    const { rerender } = render(
      <GuideMapView
        lodging={demoLodging}
        pois={demoPois}
        selectedPoiId={null}
        selectedCategorySlug={null}
        onFilter={jest.fn()}
        onSelectPoi={onSelectPoi}
        onDeselectPoi={jest.fn()}
        onOpenPoi={onOpenPoi}
      />,
    )
    fireEvent.click(
      screen.getByRole('button', {
        name: `Sélectionner ${porcherey?.name}`,
      }),
    )
    expect(onSelectPoi).toHaveBeenCalledWith(porcherey)

    rerender(
      <GuideMapView
        lodging={demoLodging}
        pois={demoPois}
        selectedPoiId={porcherey?.id ?? null}
        selectedCategorySlug={null}
        onFilter={jest.fn()}
        onSelectPoi={onSelectPoi}
        onDeselectPoi={jest.fn()}
        onOpenPoi={onOpenPoi}
      />,
    )
    fireEvent.click(
      screen.getByRole('button', {
        name: `Ouvrir la fiche ${porcherey?.name}`,
      }),
    )
    expect(onOpenPoi).toHaveBeenCalledWith(porcherey)
  })

  it('closes the selected POI preview when the map background is clicked', () => {
    const porcherey = demoPois.find(poi => poi.slug === 'alpage-de-porcherey')
    expect(porcherey).toBeDefined()
    const onDeselectPoi = jest.fn()

    render(
      <GuideMapView
        lodging={demoLodging}
        pois={demoPois}
        selectedPoiId={porcherey?.id ?? null}
        selectedCategorySlug={null}
        onFilter={jest.fn()}
        onSelectPoi={jest.fn()}
        onDeselectPoi={onDeselectPoi}
        onOpenPoi={jest.fn()}
      />,
    )

    expect(
      screen.getByRole('button', { name: `Ouvrir la fiche ${porcherey?.name}` }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('mapbox-map'))

    expect(onDeselectPoi).toHaveBeenCalledTimes(1)
  })
})
