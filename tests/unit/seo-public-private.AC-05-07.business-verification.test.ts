import { homeMetadata } from '@/features/seo/lib/metadata'

it('042 AC-05-07 exposes the ChatGPT Business Hub verification tag on the homepage', () => {
  expect(homeMetadata().other?.['business-profile-verification']).toBe(
    'R387QirDZfRAGoOVx-Dl8QA5lZRhSSfgJk5EAplqnoc',
  )
})
