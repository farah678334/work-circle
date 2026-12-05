// One place for every call to Farah's backend.
// It adds the login token to each request and handles expired logins.

// The backend address comes from frontend/.env (VITE_API_URL=http://localhost:5000)
const API_URL = import.meta.env.VITE_API_URL

// ---- Token helpers (tokens live in the browser's localStorage) ----

export function saveTokens(session) {
  localStorage.setItem('access_token', session.access_token)
  localStorage.setItem('refresh_token', session.refresh_token)
  localStorage.setItem('expires_at', session.expires_at)
}

export function getToken() {
  return localStorage.getItem('access_token')
}

export function getRefreshToken() {
  return localStorage.getItem('refresh_token')
}

export function clearTokens() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
  localStorage.removeItem('expires_at')
}

// ---- The main helper ----
// Usage:  const me = await apiFetch('/api/me')
//         await apiFetch('/api/something', { method: 'POST', body: { text: 'hi' } })
export async function apiFetch(path, options = {}) {
  const headers = { ...options.headers }

  // If we have a token, send it: "Authorization: Bearer <token>"
  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  // Turn a plain object body into JSON.
  // (FormData, used later for file uploads, is sent as it is.)
  let body = options.body
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(API_URL + path, { ...options, headers, body })
  } catch {
    // fetch only fails like this when the server cannot be reached at all
    throw new Error('Cannot reach the server. Is the backend running?')
  }

  // Read the JSON answer (some answers may have no body)
  const data = await response.json().catch(() => null)

  // 401 = not logged in or token expired (it lasts about 1 hour).
  // Clear the tokens and send the user back to the login page.
  // (Not for the login request itself: there 401 just means "wrong password".)
  if (response.status === 401 && path !== '/api/auth/login') {
    clearTokens()
    window.location.href = '/login'
  }

  // Any other error: throw it so the page can show the message
  if (!response.ok) {
    throw new Error(data?.error || 'Something went wrong. Please try again.')
  }

  return data
}
