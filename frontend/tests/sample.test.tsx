/// <reference types="@vitest/browser/matchers" />
import { describe, expect, test, beforeAll, afterEach, afterAll } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { setupWorker } from 'msw/browser' 
import { http, HttpResponse } from 'msw'
import React from 'react'
import { page } from 'vitest/browser' 

// The app's stylesheet, as main.tsx loads it: layouts hide the desktop sidebar
// or the phone menu with CSS, so without it both would be on the page
import '@/index.css'
import App from '@/components/site/App.tsx'
import AuthProvider from '@/components/authentication/AuthContext.tsx'

// Helper function that mirrors your index.tsx provider hierarchy
// Specify the exact route where FormsPage renders (e.g., '/account')
const renderWithProviders = (ui: React.ReactElement, { route = '/account' } = {}) => {
    return render(
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          {ui}
        </AuthProvider>
      </MemoryRouter>
    )
  }

// 1. MSW Network Handlers
const mockHandlers = [
    http.get('/api/me', async () => {
        return new HttpResponse(null, { status: 401 });
    }),

    http.post('/api/validate_user', async ({ request }) => {
        const body = (await request.json()) as { username: string }
        if (body.username.toLowerCase() === 'taken_username') {
        return HttpResponse.json({ detail: 'Username not available.' }, { status: 400 })
        }
        return HttpResponse.json({ status: 'valid', username: 'Username is available' })
    }),

    http.post('/api/login', async ({ request }) => {
        const body = (await request.json()) as { username: string; password: string }
        if (body.username === 'valid_user' && body.password === 'password123') {
        // A staff role, so the staff-only Patients page is reachable
        return HttpResponse.json({ status: 'authenticated', id: 1, username: body.username, first_name: 'Val', role: 'provider' })
        }
        return HttpResponse.json({ detail: 'Invalid credentials.' }, { status: 400 })
    }),

    // The home dashboard loads the user's events right after login
    http.get('/api/get_events', async () => {
        return HttpResponse.json([])
    }),

    // ...and, for staff, recent chart entries
    http.get('/api/get_patients', async () => {
        return HttpResponse.json([])
    }),
]

const worker = setupWorker(...mockHandlers)

beforeAll(async () => {
  await worker.start({ onUnhandledRequest: 'bypass', quiet: true })
})

afterEach(() => {
  worker.resetHandlers()
})

afterAll(() => {
  worker.stop()
})

// 2. Test Cases

describe('Frontend Authentication View Flows', () => {

  test('displays an error message when submitting invalid login credentials', async () => {
    await renderWithProviders(<App />)

    const usernameInput = page.getByLabelText(/username/i)
    const passwordInput = page.getByLabelText(/password/i)
    const submitButton = page.getByRole('button', { name: /log in/i })

    await usernameInput.fill('wrong_user')
    await passwordInput.fill('wrong_password')
    await submitButton.click()

    const errorMessage = page.getByText(/invalid credentials/i)
    await expect.element(errorMessage).toBeInTheDocument()
  })

  test('successfully authenticates and redirects user on correct credentials', async () => {
    await renderWithProviders(<App />)

    const usernameInput = page.getByLabelText(/username/i)
    const passwordInput = page.getByLabelText(/password/i)
    const submitButton = page.getByRole('button', { name: /log in/i })

    await usernameInput.fill('valid_user')
    await passwordInput.fill('password123')
    await submitButton.click()

    // The home dashboard; get_events is mocked empty
    await expect.element(page.getByRole('heading', { name: /next appointment/i })).toBeInTheDocument()
    await expect.element(page.getByText(/no upcoming appointments/i)).toBeInTheDocument()

    // The test viewport is phone-sized, so the nav links sit behind the menu toggle
    await page.getByRole('button', { name: /open menu/i }).click()

    const logoutButton = page.getByRole('button', { name: /log out/i })
    await expect.element(logoutButton).toBeInTheDocument()
  })
})

describe('Session handling', () => {

  test('a 401 mid-session sends the user to log in and says why', async () => {
    worker.use(
      http.get('/api/me', () => HttpResponse.json({ id: 1, username: 'valid_user', first_name: 'Val', role: 'provider' })),
      http.get('/api/get_patients', () => new HttpResponse(null, { status: 401 })),
    )

    await renderWithProviders(<App />, { route: '/patients' })

    await expect.element(page.getByText(/your session expired/i)).toBeInTheDocument()
    await expect.element(page.getByLabelText(/username/i)).toBeInTheDocument()
  })

  test('logging in returns to the page that required it', async () => {
    worker.use(
      http.get('/api/get_patients', () => HttpResponse.json([])),
    )

    await renderWithProviders(<App />, { route: '/patients' })

    // Not logged in: redirected to the login form, with no expiry message
    await page.getByLabelText(/username/i).fill('valid_user')
    await page.getByLabelText(/password/i).fill('password123')
    await expect.element(page.getByText(/your session expired/i)).not.toBeInTheDocument()
    await page.getByRole('button', { name: /log in/i }).click()

    await expect.element(page.getByPlaceholder(/search patient/i)).toBeInTheDocument()
  })
})