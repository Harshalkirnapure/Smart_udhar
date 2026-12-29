import crypto from 'node:crypto'

const b64 = (buf) => Buffer.from(buf).toString('base64url')

function sign(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url')
}

export function createToken(payload, secret, ttlSeconds = 60 * 60 * 24 * 7) {
  const now = Math.floor(Date.now() / 1000)
  const body = { ...payload, iat: now, exp: now + ttlSeconds }
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const data = `${head}.${b64(JSON.stringify(body))}`
  return `${data}.${sign(data, secret)}`
}

export function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [head, payload, sig] = parts
  const expected = sign(`${head}.${payload}`, secret)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!body.exp || body.exp < Math.floor(Date.now() / 1000)) return null
    return body
  } catch {
    return null
  }
}

export function passwordMatches(input, expected) {
  const a = crypto.createHash('sha256').update(String(input ?? '')).digest()
  const b = crypto.createHash('sha256').update(String(expected ?? '')).digest()
  return crypto.timingSafeEqual(a, b)
}
