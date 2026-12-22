import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { atPlace, formatFrenchWelcomeLine } from '@/shared/lib/french-place'
import { prisma } from '@/shared/lib/prisma'
import { SITE, siteBaseUrl } from './site'

const previewAgent = /facebookexternalhit|Facebot|WhatsApp|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|SkypeUriPreview|Applebot|Airbnb(?:Bot|Crawler|Preview)|LinkPreview|Google-PageRenderer/i
const slug = z.string().regex(/^[a-z0-9-]+$/).max(200)

export function wantsGuidePreview(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false
  if (request.headers.get('sec-fetch-mode') === 'navigate') return false
  return previewAgent.test(request.headers.get('user-agent') ?? '')
    || request.headers.get('sec-purpose') === 'preview'
}

const published = {
  publication_status: 'published',
  deleted_at: null,
  lodging: { is_active: true, deleted_at: null },
} as const

const activeCity = { is_active: true, deleted_at: null }

export async function guideCoverUrl(value: string) {
  const parsed = slug.safeParse(value)
  if (!parsed.success) return null
  const profile = await prisma.lodgingPublicProfile.findFirst({
    where: { ...published, slug: parsed.data, city: activeCity },
    select: {
      photos: {
        where: { deleted_at: null },
        orderBy: [{ is_cover: 'desc' }, { sort_order: 'asc' }, { created_at: 'asc' }],
        take: 1,
        select: { url: true },
      },
    },
  })
  return profile?.photos[0]?.url
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export async function guidePreview(request: NextRequest, lodgingId: string) {
  const city = request.nextUrl.pathname.split('/')[2]
  const id = z.string().uuid().safeParse(lodgingId)
  const profile = id.success && (!city || slug.safeParse(city).success)
    ? await prisma.lodgingPublicProfile.findFirst({
        where: { ...published, lodging_id: id.data, city: { ...activeCity, ...(city && { slug: city }) } },
        select: { title: true, slug: true, city: { select: { name: true } } },
      }).catch(() => null)
    : null
  const title = escapeHtml(profile ? formatFrenchWelcomeLine(profile.title) : 'Votre guide de séjour MyStay')
  const place = profile ? ' ' + atPlace(profile.city.name) : ''
  const description = escapeHtml(`Votre guide de séjour${place}. Informations pratiques, restaurants et activités pour profiter de votre séjour.`)
  const path = profile && slug.safeParse(profile.slug).success
    ? `/logements/${profile.slug}/guide.jpg`
    : '/og-mystay.png'
  const image = escapeHtml(siteBaseUrl() + path)
  const robots = 'noindex, nofollow, noarchive'
  const html = `<!doctype html><html lang="fr"><head>
<meta charset="utf-8"><title>${title}</title>
<meta name="robots" content="${robots}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:locale" content="${SITE.locale}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head><body></body></html>`
  return new NextResponse(request.method === 'HEAD' ? null : html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': robots,
      'Referrer-Policy': 'no-referrer',
      Vary: 'User-Agent, Sec-Fetch-Mode, Sec-Purpose',
    },
  })
}
