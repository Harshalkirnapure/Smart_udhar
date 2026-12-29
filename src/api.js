export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const TOKEN_KEY = 'smart-udhar-token'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage not available
  }
}

export class ApiError extends Error {
  constructor(message, status, hi) {
    super(message)
    this.status = status
    this.hi = hi || ''
  }
  text(lang) {
    return lang === 'hi' && this.hi ? this.hi : this.message
  }
}

export function errText(err, lang) {
  if (!err) return ''
  if (typeof err.text === 'function') return err.text(lang)
  return err.message || ''
}

async function request(url, options = {}) {
  const token = getToken()
  const res = await fetch(API_BASE + url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    // ignore empty body
  }
  if (!res.ok) {
    if (res.status === 401) setToken('')
    throw new ApiError(
      (data && data.error) || `Request failed (${res.status})`,
      res.status,
      (data && data.error_hi) || '',
    )
  }
  return data
}

// Read the logged-in user (username, name, role) from the token.
export function getUser() {
  const token = getToken()
  if (!token) return null
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = part.length % 4 ? '='.repeat(4 - (part.length % 4)) : ''
    return JSON.parse(atob(part + pad))
  } catch {
    return null
  }
}

export const api = {
  login: (username, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  listUsers: () => request('/api/users'),
  addUser: (body) => request('/api/users', { method: 'POST', body: JSON.stringify(body) }),
  changePassword: (username, body) =>
    request(`/api/users/${encodeURIComponent(username)}/password`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteUser: (username) => request(`/api/users/${encodeURIComponent(username)}`, { method: 'DELETE' }),
  overview: () => request('/api/overview'),
  customer: (id) => request(`/api/customers/${id}`),
  statementPdfUrl: (id) => `${API_BASE}/api/customers/${id}/statement.pdf`,
  addCustomer: (body) => request('/api/customers', { method: 'POST', body: JSON.stringify(body) }),
  addBill: (customerId, body) =>
    request(`/api/customers/${customerId}/bills`, { method: 'POST', body: JSON.stringify(body) }),
  addPayment: (customerId, body) =>
    request(`/api/customers/${customerId}/payments`, { method: 'POST', body: JSON.stringify(body) }),
  updateBill: (billId, body) =>
    request(`/api/bills/${billId}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteBill: (billId) => request(`/api/bills/${billId}`, { method: 'DELETE' }),
  updatePayment: (paymentId, body) =>
    request(`/api/payments/${paymentId}`, { method: 'PUT', body: JSON.stringify(body) }),
  deletePayment: (paymentId) => request(`/api/payments/${paymentId}`, { method: 'DELETE' }),
  remindBill: (billId) => request(`/api/bills/${billId}/reminder`, { method: 'POST' }),
  remindCustomer: (customerId) => request(`/api/customers/${customerId}/reminder`, { method: 'POST' }),
  saveSettings: (body) => request('/api/settings', { method: 'PUT', body: JSON.stringify(body) }),
  // Auth-protected PDF download.
  async statementPdfBlob(id) {
    const token = getToken()
    const res = await fetch(`${API_BASE}/api/customers/${id}/statement.pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) {
      if (res.status === 401) setToken('')
      throw new ApiError('Could not create the statement PDF', res.status, 'PDF नहीं बन पाई')
    }
    return res.blob()
  },
}
