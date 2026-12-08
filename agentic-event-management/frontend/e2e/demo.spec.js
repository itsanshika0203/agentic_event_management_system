// Final demonstration scenario from the project brief.
// Prereqs: backend running with seeded data (python -m app.scripts.seed), frontend on :5173.
import { expect, test } from '@playwright/test'

const ADMIN = { email: 'admin@example.com', password: 'Admin@12345' }
const USER = { email: 'user@example.com', password: 'User@12345' }
const TITLE = `AI Workshop E2E ${Date.now()}`

async function login(page, { email, password }) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/dashboard/)
}

test('protected routes redirect to login', async ({ page }) => {
  await page.goto('/events')
  await expect(page).toHaveURL(/login/)
})

test('admin creates an AI workshop, user registers via the assistant, admin inspects logs', async ({ page }) => {
  // 1-2. Admin logs in and creates an event
  await login(page, ADMIN)
  await page.goto('/events/new')
  await page.getByLabel('Title').fill(TITLE)
  await page.getByLabel('Description').fill('Hands-on AI workshop created by the E2E test')
  await page.getByLabel('Venue').selectOption({ label: 'Main Auditorium (capacity 200)' })
  const d = new Date(Date.now() + 40 * 24 * 3600 * 1000).toISOString().slice(0, 10)
  await page.getByLabel('Starts').fill(`${d}T14:00`)
  await page.getByLabel('Ends').fill(`${d}T16:00`)
  await page.getByLabel('Capacity').fill('20')
  await page.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()

  // 3-4. User logs in and opens the assistant
  await page.getByRole('button', { name: 'Sign out' }).click()
  await login(page, USER)
  await page.getByRole('link', { name: 'AI Assistant' }).click()

  // 5-6. Search
  await page.getByLabel('Message').fill('Find an AI workshop')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('search_events()').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(TITLE).first()).toBeVisible()

  // 7-8. Register (agent checks availability, then registers)
  await page.getByLabel('Message').fill(`Register me for event "${TITLE}"`)
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('register_participant()').first()).toBeVisible({ timeout: 20_000 })

  // 9-10. Policy question answered via RAG
  await page.getByLabel('Message').fill('What is the cancellation policy?')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('search_event_policy()').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('cancellation_policy.pdf').first()).toBeVisible()

  // 11. Dashboard reflects the registration
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('Confirmed registrations')).toBeVisible()

  // 12. Admin inspects agent activity
  await page.getByRole('button', { name: 'Sign out' }).click()
  await login(page, ADMIN)
  await page.goto('/admin/agent-activity')
  await expect(page.getByText('register_participant').first()).toBeVisible()
})

test('non-admin cannot open admin pages', async ({ page }) => {
  await login(page, USER)
  await page.goto('/admin/users')
  await expect(page).toHaveURL(/dashboard/)
})
