/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react'
import { GuideI18nProvider } from '@/features/guide-i18n/components/GuideI18nProvider'
import { GuideRotateNotice } from '@/features/guide-pwa/components/GuideRotateNotice'

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }))

// jsdom n'évalue pas les media queries : on vérifie la règle CSS portée par les classes.
describe('059 AC-04-02 — écran « Tournez votre téléphone »', () => {
  it('is hidden by default and only shown on small landscape screens', () => {
    render(<GuideI18nProvider initialLocale="fr"><GuideRotateNotice /></GuideI18nProvider>)
    const notice = screen.getByTestId('guide-rotate-notice')
    expect(notice).toHaveClass('hidden', 'fixed', 'inset-0')
    expect(notice.className).toContain('[@media(orientation:landscape)_and_(max-height:500px)]:flex')
  })

  it('covers the guide with the French message and a phone icon', () => {
    render(<GuideI18nProvider initialLocale="fr"><GuideRotateNotice /></GuideI18nProvider>)
    const notice = screen.getByTestId('guide-rotate-notice')
    expect(screen.getByText('Tournez votre téléphone')).toBeInTheDocument()
    expect(screen.getByText("Le guide s'affiche en mode portrait.")).toBeInTheDocument()
    expect(notice.querySelector('svg.lucide-smartphone')).toBeInTheDocument()
  })

  it('shows the English message', () => {
    render(<GuideI18nProvider initialLocale="en"><GuideRotateNotice /></GuideI18nProvider>)
    expect(screen.getByText('Rotate your phone')).toBeInTheDocument()
    expect(screen.getByText('The guide is shown in portrait mode.')).toBeInTheDocument()
  })
})
