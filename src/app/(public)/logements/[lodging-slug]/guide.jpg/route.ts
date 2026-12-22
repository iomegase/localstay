import sharp from 'sharp'
import { guideCoverUrl } from '@/features/seo/lib/guide-preview'
import { siteBaseUrl } from '@/features/seo/lib/site'

async function readCover(slug: string) {
  const source = await guideCoverUrl(slug)
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!source || !storage) return null
  const url = new URL(source)
  if (url.protocol !== 'https:' || url.origin !== new URL(storage).origin
    || !url.pathname.startsWith('/storage/v1/object/public/guide-photos/lodgings/')
    || url.search || url.hash) return null

  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000) })
  if (!response.ok) return null
  return sharp(await response.arrayBuffer()).rotate().resize(1200, 630).jpeg({ quality: 85 }).toBuffer()
}

export async function GET(_request: Request, context: { params: Promise<{ 'lodging-slug': string }> }) {
  const params = await context.params
  const image = await readCover(params['lodging-slug']).catch(() => null)
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  if (!image) {
    return new Response(null, { status: 302, headers: { ...headers, Location: siteBaseUrl() + '/og-mystay.png' } })
  }
  return new Response(new Uint8Array(image), { headers: { ...headers, 'Content-Type': 'image/jpeg' } })
}
