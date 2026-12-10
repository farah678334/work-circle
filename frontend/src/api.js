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
//         await apiFetch('/api/requests/track', { method: 'POST', body: {...}, isPublic: true })
// isPublic: true = a route anyone may use without logging in (the /track page):
// no token is sent, and an error never sends the person to the login page.
export async function apiFetch(path, options = {}) {
  const { isPublic, ...fetchOptions } = options // isPublic is ours, not fetch's
  const headers = { ...fetchOptions.headers }

  // If we have a token, send it: "Authorization: Bearer <token>"
  const token = getToken()
  if (token && !isPublic) {
    headers.Authorization = `Bearer ${token}`
  }

  // Turn a plain object body into JSON.
  // (FormData, used later for file uploads, is sent as it is.)
  let body = fetchOptions.body
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(API_URL + path, { ...fetchOptions, headers, body })
  } catch {
    // fetch only fails like this when the server cannot be reached at all
    throw new Error('Cannot reach the server. Check your internet connection and try again.')
  }

  // Read the JSON answer (some answers may have no body)
  const data = await response.json().catch(() => null)

  // 401 = not logged in or token expired (it lasts about 1 hour).
  // Clear the tokens and send the user back to the login page.
  // (Not for the login request itself: there 401 just means "wrong password".)
  if (response.status === 401 && path !== '/api/auth/login' && !isPublic) {
    clearTokens()
    window.location.href = '/login'
  }

  // Any other error: throw it so the page can show the message
  if (!response.ok) {
    throw new Error(data?.error || 'Something went wrong. Please try again.')
  }

  return data
}

// ---- Downloading a file that needs the token (e.g. the Excel export) ----
// A plain <a href> link can't send the "Authorization" header, so instead:
// 1) fetch the file WITH the token, 2) keep it in memory as a "blob",
// 3) make a temporary link to that blob and click it, so the browser saves it.
// Usage:  await apiDownload('/api/attendance/export?month=2026-12', 'attendance-2026-12.xlsx')
export async function apiDownload(path, fallbackName) {
  const headers = {}
  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(API_URL + path, { headers })
  } catch {
    throw new Error('Cannot reach the server. Check your internet connection and try again.')
  }

  // Same as apiFetch: expired login -> back to the login page
  if (response.status === 401) {
    clearTokens()
    window.location.href = '/login'
  }

  // On errors the backend sends JSON { error } instead of a file
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || 'The download failed. Please try again.')
  }

  // The file name, from a header like: attachment; filename="attendance-2026-12.xlsx"
  // (If the browser can't read that header, we use the fallback name.)
  const disposition = response.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="?([^";]+)"?/)
  const fileName = match ? match[1] : fallbackName

  // The file itself, kept in the browser's memory
  const blob = await response.blob()
  const url = URL.createObjectURL(blob) // a temporary address for the blob

  // A hidden link with "download": clicking it saves the file
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()

  // Free the memory a moment later (after the browser has started saving)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
