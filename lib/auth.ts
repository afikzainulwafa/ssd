const encoder = new TextEncoder()

export const SESSION_COOKIE_NAME = 'smarttrack_session'
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7 // 7 days

function getAuthSecret(): string {
  return process.env.SMARTTRACK_AUTH_SECRET || 'smarttrack-internal-mockup-secret-2026'
}

export function getExpectedCredentials(): { username: string; passcode: string } {
  return {
    username: (process.env.SMARTTRACK_ACCESS_USER || 'smarttrack').trim(),
    passcode: (process.env.SMARTTRACK_ACCESS_PASS || 'SmartTrack2026!').trim(),
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function signPayload(payloadB64: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getAuthSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64))
  return toBase64Url(new Uint8Array(sig))
}

export async function createSessionToken(username: string): Promise<string> {
  const payload = {
    u: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  }
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)))
  const sigB64 = await signPayload(payloadB64)
  return `${payloadB64}.${sigB64}`
}

export async function verifySessionToken(token: string | undefined): Promise<{ valid: boolean; username?: string }> {
  if (!token || !token.includes('.')) return { valid: false }
  const [payloadB64, sigB64] = token.split('.')
  if (!payloadB64 || !sigB64) return { valid: false }

  try {
    const expectedSig = await signPayload(payloadB64)
    if (sigB64 !== expectedSig) return { valid: false }
    const decoded = new TextDecoder().decode(fromBase64Url(payloadB64))
    const parsed = JSON.parse(decoded) as { u?: string; exp?: number }
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return { valid: false }
    }
    return { valid: true, username: parsed.u || 'smarttrack' }
  } catch {
    return { valid: false }
  }
}
