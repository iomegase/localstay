import { NextRequest } from 'next/server'
import sharp from 'sharp'
import { proxy } from '@/proxy'
import { GET } from '@/app/(public)/logements/[lodging-slug]/guide.jpg/route'

const mockProfile = jest.fn()
jest.mock('@/shared/lib/prisma', () => ({
  prisma: { lodgingPublicProfile: { findFirst: (...args: unknown[]) => mockProfile(...args) } },
}))
jest.mock('@/shared/lib/supabase', () => ({ createSupabaseMiddlewareClient: jest.fn() }))

const id = '11111111-1111-4111-8111-111111111111'
const path = '/guide/saint-gervais-les-bains'
const profile = { slug: 'le-chalet', title: 'Le Chalet & "Spa"', city: { name: 'Saint-Gervais-les-Bains' } }
function request(agent: string, route = path, method = 'GET') {
  return new NextRequest(`https://example.test${route}?lodging=${id}&token=private-test`, {
    method, headers: { 'user-agent': agent },
  })
}

beforeEach(() => {
  mockProfile.mockReset().mockResolvedValue(profile)
})

describe('042 AC-03-06 — partage du guide', () => {
  it.each(['WhatsApp/2', 'facebookexternalhit/1.1', 'TelegramBot', 'AirbnbBot', 'Applebot'])(
    'répond à %s sans ouvrir de séjour', async agent => {
      const res = await proxy(request(agent))
      expect(res.status).toBe(200)
      expect(res.headers.has('location')).toBe(false)
      expect(res.headers.has('set-cookie')).toBe(false)
      expect(res.headers.get('cache-control')).toContain('no-store')
      expect(res.headers.get('x-robots-tag')).toContain('noindex')
      const html = await res.text()
      expect(html).toContain('og:title" content="Bienvenue au Chalet &amp; &quot;Spa&quot;')
      expect(html).toContain('Votre guide de séjour à Saint-Gervais-les-Bains')
      expect(html).toContain('/logements/le-chalet/guide.jpg')
      expect(html).not.toContain(id)
      expect(html).not.toContain('private-test')
      expect(mockProfile).toHaveBeenCalledWith(expect.objectContaining({
        where: {
          lodging_id: id, publication_status: 'published', deleted_at: null,
          city: { slug: 'saint-gervais-les-bains', is_active: true, deleted_at: null },
          lodging: { is_active: true, deleted_at: null },
        },
      }))
    },
  )

  it('ne redirige pas l’aperçu direct du séjour, y compris HEAD', async () => {
    const res = await proxy(request('Slackbot', '/sejour', 'HEAD'))
    expect(res.status).toBe(200)
    expect(res.headers.has('set-cookie')).toBe(false)
    expect(await res.text()).toBe('')
  })

  it('reste générique sans fiche publiée ou si la lecture échoue', async () => {
    mockProfile.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('unavailable'))
    for (const route of [path, '/sejour']) {
      const html = await (await proxy(request('Discordbot', route))).text()
      expect(html).toContain('/og-mystay.png')
      expect(html).not.toContain(id)
      expect(html).not.toContain('Chalet')
    }
  })

  it('conserve le parcours du voyageur dans le navigateur intégré Airbnb', async () => {
    const res = await proxy(request('Mozilla/5.0 Airbnb/24'))
    expect(res.headers.get('location')).toContain('/sejour?lodging=')
    expect(mockProfile).not.toHaveBeenCalled()
  })
})

describe('042 AC-03-07 — couverture publique', () => {
  const storage = 'https://storage.example.test'
  const original = process.env.NEXT_PUBLIC_SUPABASE_URL
  const get = () => GET(new Request('https://example.test/logements/le-chalet/guide.jpg'), {
    params: Promise.resolve({ 'lodging-slug': profile.slug }),
  })
  beforeEach(() => { process.env.NEXT_PUBLIC_SUPABASE_URL = storage })
  afterEach(() => {
    jest.restoreAllMocks()
    if (original === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = original
  })

  it('convertit la photo publique en JPEG sans redirection vers le stockage', async () => {
    const url = storage + '/storage/v1/object/public/guide-photos/lodgings/' + id + '/showcase/1.webp'
    mockProfile.mockResolvedValue({ photos: [{ url }] })
    const photo = await sharp({ create: { width: 40, height: 40, channels: 3, background: 'white' } }).webp().toBuffer()
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(new Uint8Array(photo)))
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.has('location')).toBe(false)
    expect(await sharp(await res.arrayBuffer()).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
    expect(mockProfile).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ slug: profile.slug, publication_status: 'published', deleted_at: null }),
    }))
  })

  it('utilise le visuel MyStay sans publication, photo ou origine reconnue', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('unexpected'))
    for (const row of [null, { photos: [] }, { photos: [{ url: 'https://other.example.test/image' }] }]) {
      mockProfile.mockResolvedValue(row)
      expect((await get()).headers.get('location')).toContain('/og-mystay.png')
    }
    expect(fetch).not.toHaveBeenCalled()
  })
})
