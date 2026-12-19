// The only place in React that talks to the server.

const COMPANY_KEY = 'taskflow.company'

// The company a super admin has opened: { id, name } or null.
// It only selects what to show. The server checks who may use it.
export function readCompany() {
  try {
    return JSON.parse(sessionStorage.getItem(COMPANY_KEY))
  } catch {
    return null
  }
}

let company = readCompany()

export function saveCompany(next) {
  company = next
  try {
    if (next) sessionStorage.setItem(COMPANY_KEY, JSON.stringify(next))
    else sessionStorage.removeItem(COMPANY_KEY)
  } catch {
    /* storage blocked: the choice is kept until the page reloads */
  }
}

// AuthProvider sets this, to show the login page when a session has ended.
let onSessionEnd = () => {}
export const setSessionEndHandler = (handler) => {
  onSessionEnd = handler
}

export async function api(path, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(company && { 'X-Company-Id': company.id }),
      },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error('No connection to the server. Please try again.')
  }

  const data = await response.json().catch(() => null)

  if (!response.ok || !data) {
    if (response.status === 401 && path !== '/auth/login') onSessionEnd()
    const error = new Error(data?.message || 'The server is not available. Please try again.')
    error.status = response.status
    throw error
  }
  return data
}

export const post = (path, body = {}) => api(path, { method: 'POST', body })
export const patch = (path, body) => api(path, { method: 'PATCH', body })
export const put = (path, body = {}) => api(path, { method: 'PUT', body })
export const remove = (path) => api(path, { method: 'DELETE' })
