import { homeMetadata } from '@/features/seo/lib/metadata'

it('042 AC-05-07 exposes the ChatGPT Business Hub verification tag on the homepage', () => {
  expect(homeMetadata().other?.['business-profile-verification']).toBe(
    '18vN29z3f5ztKycSL8dDBeHDdGp80j4jYMeLSYzxNa0',
  )
})
