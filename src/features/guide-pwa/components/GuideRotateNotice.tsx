'use client'

import { RotateCw, Smartphone } from 'lucide-react'
import { useGuideMessages } from '@/features/guide-i18n/components/GuideI18nContext'

/**
 * Spec 059 AC-04-02 (amendement A2, PO 2026-12-11) : le guide reste en portrait.
 * Le web ne peut pas bloquer la rotation sur iPhone, ni dans un navigateur Android :
 * sur un petit écran tenu à l'horizontale, cet écran recouvre le guide et demande
 * de tourner le téléphone. Règle en CSS uniquement (masqué par défaut, affiché en
 * paysage quand la hauteur ne dépasse pas 500 px) : tablettes et ordinateurs ne
 * sont pas concernés.
 */
export function GuideRotateNotice() {
  const m = useGuideMessages()

  return (
    <div
      data-testid="guide-rotate-notice"
      className="fixed inset-0 z-[1000] hidden flex-col items-center justify-center gap-4 bg-white px-8 text-center text-[#202b3a] [@media(orientation:landscape)_and_(max-height:500px)]:flex"
    >
      <span className="relative grid h-16 w-16 place-items-center rounded-[20px] bg-[#FDF2F8]">
        <Smartphone className="h-9 w-9 text-[#DB2777]" strokeWidth={1.5} aria-hidden="true" />
        <RotateCw
          className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-white text-[#DB2777]"
          strokeWidth={2}
          aria-hidden="true"
        />
      </span>
      <p className="text-[20px] font-bold tracking-[-0.025em]">{m.rotate.title}</p>
      <p className="text-[14px] text-[#747F92]">{m.rotate.body}</p>
    </div>
  )
}
