import { NextResponse } from 'next/server'
import { createSessionToken, getExpectedCredentials, SESSION_COOKIE_NAME } from '@/lib/auth'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const username = String(body?.username || '').trim()
    const passcode = String(body?.passcode || '').trim()

    const expected = getExpectedCredentials()
    if (username !== expected.username || passcode !== expected.passcode) {
      return NextResponse.json(
        { ok: false, error: 'Username atau passcode salah.' },
        { status: 401 }
      )
    }

    const token = await createSessionToken(username)
    const response = NextResponse.json({ ok: true, username })
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === 'production' && process.env.VERCEL === '1',
    })
    return response
  } catch {
    return NextResponse.json({ ok: false, error: 'Permintaan tidak valid.' }, { status: 400 })
  }
}
