'use client'

import React, { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Lock, User, Eye, EyeOff, ShieldCheck } from 'lucide-react'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = searchParams.get('next') || '/project-monitoring'

  const [username, setUsername] = useState('')
  const [passcode, setPasscode] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, passcode }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error || 'Username atau passcode tidak valid.')
        setLoading(false)
        return
      }
      router.push(nextPath)
      router.refresh()
    } catch {
      setError('Gagal menghubungi server login.')
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #e8ecf4 0%, #dbeafe 50%, #e0f2fe 100%)',
        padding: '20px',
      }}
    >
      <div
        className="container-panel-line"
        style={{
          width: '100%',
          maxWidth: '400px',
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid var(--border)',
          boxShadow: '0 20px 45px rgba(26, 39, 68, 0.12)',
          padding: '28px 26px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '22px', textAlign: 'center' }}>
          <img
            src="/sinarmas-logo.png"
            alt="Sinarmas Agribusiness and Food"
            style={{ height: '42px', objectFit: 'contain', marginBottom: '12px' }}
          />
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#e3effd',
              color: '#1565d8',
              fontSize: '11px',
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: '14px',
              marginBottom: '8px',
            }}
          >
            <ShieldCheck size={13} />
            Akses Terbatas · Internal SmartTrack
          </div>
          <h1 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: 'var(--text)' }}>
            Masuk ke SmartTrack
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
            Mockup & Monitoring Proyek IT Development
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '5px' }}>
              Username
            </label>
            <div style={{ position: 'relative' }}>
              <User size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username tim"
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 34px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: '#f8fafc',
                  fontSize: '13px',
                  color: 'var(--text)',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '5px' }}>
              Passcode
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Masukkan passcode akses"
                style={{
                  width: '100%',
                  padding: '9px 36px 9px 34px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: '#f8fafc',
                  fontSize: '13px',
                  color: 'var(--text)',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  padding: '2px',
                }}
                aria-label={showPass ? 'Sembunyikan passcode' : 'Lihat passcode'}
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {error && (
            <div
              style={{
                background: '#ffebee',
                border: '1px solid #ef9a9a',
                color: '#b71c1c',
                fontSize: '12px',
                fontWeight: 600,
                padding: '8px 10px',
                borderRadius: '8px',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: '4px',
              width: '100%',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: loading ? '#93c5fd' : 'var(--primary)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 4px 12px rgba(21, 101, 216, 0.25)',
            }}
          >
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#e8ecf4' }} />}>
      <LoginForm />
    </Suspense>
  )
}
