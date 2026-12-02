'use client'

import React, { useMemo, useState, useEffect } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { BugSeverity, ProjectBug } from '@/lib/bug-monitoring-db'

function getSeverityStyle(sev: BugSeverity): { bg: string; color: string; border: string } {
  switch (sev) {
    case 'Critical':
      return { bg: '#b71c1c', color: '#ffffff', border: '#991b1b' }
    case 'High':
      return { bg: '#ffebee', color: '#c62828', border: '#ef9a9a' }
    case 'Medium':
      return { bg: '#fff8e1', color: '#f57f17', border: '#ffe082' }
    case 'Low':
    default:
      return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' }
  }
}

interface BugGanttChartViewProps {
  bugs: ProjectBug[]
  onSelectBug: (bug: ProjectBug) => void
}

const DAY_MS = 86400000

function parseDateMs(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00')
  return isNaN(d.getTime()) ? Date.now() : d.getTime()
}

function formatDateShort(dateStr?: string): string {
  if (!dateStr) return '-'
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  const m = parseInt(parts[1], 10) - 1
  return `${parseInt(parts[2], 10)} ${months[m] || parts[1]}`
}

interface TimelineSegment {
  label: string
  color: string
  startMs: number
  endMs: number
}

function buildSegments(bug: ProjectBug, todayMs: number): { segments: TimelineSegment[]; endMs: number; days: number } {
  const startMs = parseDateMs(bug.createdAt)
  const isDone = bug.status === 'Verified' || bug.status === 'Closed'
  const rawEndMs = isDone
    ? parseDateMs(bug.closedAt || bug.updatedAt || bug.createdAt)
    : Math.max(todayMs, startMs)
  const endMs = Math.max(startMs + DAY_MS, rawEndMs + DAY_MS)
  const days = Math.max(1, Math.round((rawEndMs - startMs) / DAY_MS) + 1)

  const tInProg = bug.inProgressAt ? Math.max(startMs, parseDateMs(bug.inProgressAt)) : null
  const tFixed = bug.fixedAt ? Math.max(tInProg || startMs, parseDateMs(bug.fixedAt)) : null
  const tClosed = isDone ? Math.max(tFixed || tInProg || startMs, parseDateMs(bug.closedAt || bug.updatedAt)) : null

  const segments: TimelineSegment[] = []

  if (bug.status === 'Open') {
    segments.push({ label: 'Open', color: '#e53935', startMs, endMs })
    return { segments, endMs, days }
  }

  const openEnd = tInProg ?? tFixed ?? tClosed ?? endMs
  if (openEnd > startMs) {
    segments.push({ label: 'Open', color: '#e53935', startMs, endMs: openEnd })
  }

  if (bug.status === 'In Progress') {
    const ipStart = tInProg ?? startMs
    segments.push({ label: 'In Progress', color: '#1565d8', startMs: ipStart, endMs })
    return { segments, endMs, days }
  }

  const ipStart = tInProg ?? startMs
  const ipEnd = tFixed ?? tClosed ?? endMs
  if (ipEnd > ipStart) {
    segments.push({ label: 'In Progress', color: '#1565d8', startMs: ipStart, endMs: ipEnd })
  }

  if (bug.status === 'Fixed') {
    const fxStart = tFixed ?? ipEnd
    segments.push({ label: 'Fixed', color: '#f57c00', startMs: fxStart, endMs })
    return { segments, endMs, days }
  }

  const fxStart = tFixed ?? ipEnd
  const fxEnd = tClosed ?? endMs
  if (fxEnd > fxStart) {
    segments.push({ label: 'Fixed', color: '#f57c00', startMs: fxStart, endMs: fxEnd })
  }

  const doneStart = Math.min(fxEnd, endMs - DAY_MS * 0.5)
  segments.push({ label: bug.status, color: '#2e7d32', startMs: Math.max(startMs, doneStart), endMs })

  return { segments, endMs, days }
}

export default function BugGanttChartView({ bugs, onSelectBug }: BugGanttChartViewProps) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [zoomLevel, setZoomLevel] = useState<'normal' | 'wide'>('normal')
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest' | 'severity'>('oldest')

  const sortedBugs = useMemo(() => {
    const sevWeight: Record<BugSeverity, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 }
    const list = [...bugs]
    list.sort((a, b) => {
      if (sortOrder === 'oldest') {
        const cmp = a.createdAt.localeCompare(b.createdAt)
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
      }
      if (sortOrder === 'newest') {
        const cmp = b.createdAt.localeCompare(a.createdAt)
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
      }
      const sCmp = (sevWeight[b.severity] || 0) - (sevWeight[a.severity] || 0)
      return sCmp !== 0 ? sCmp : a.createdAt.localeCompare(b.createdAt)
    })
    return list
  }, [bugs, sortOrder])

  useEffect(() => {
    if (!isFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreen])

  const { minMs, totalMs, ticks, todayPct, todayMs, totalDays } = useMemo(() => {
    const now = new Date()
    const tMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

    const starts = bugs.map((b) => parseDateMs(b.createdAt))
    const ends = bugs.map((b) => {
      const isDone = b.status === 'Verified' || b.status === 'Closed'
      return isDone ? parseDateMs(b.closedAt || b.updatedAt || b.createdAt) + DAY_MS : tMs + DAY_MS
    })

    const rawMin = starts.length ? Math.min(...starts, tMs - DAY_MS * 5) : tMs - DAY_MS * 7
    const rawMax = ends.length ? Math.max(...ends, tMs + DAY_MS * 2) : tMs + DAY_MS * 3

    const min = rawMin - DAY_MS
    const max = rawMax + DAY_MS
    const total = Math.max(DAY_MS * 7, max - min)

    const totalDays = Math.max(1, Math.round(total / DAY_MS))
    const stepDays = totalDays > 45 ? 7 : totalDays > 20 ? 3 : 1
    const tickList: Array<{ label: string; leftPct: number }> = []
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

    for (let d = 0; d <= totalDays; d += stepDays) {
      const dt = new Date(min + d * DAY_MS)
      tickList.push({
        label: `${dt.getDate()} ${months[dt.getMonth()]}`,
        leftPct: ((dt.getTime() - min) / total) * 100,
      })
    }

    const tPct = tMs >= min && tMs <= max ? ((tMs - min) / total) * 100 : null

    return { minMs: min, totalMs: total, ticks: tickList, todayPct: tPct, todayMs: tMs, totalDays }
  }, [bugs])

  if (bugs.length === 0) {
    return (
      <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
        Tidak ada item untuk ditampilkan pada Gantt Timeline.
      </div>
    )
  }

  const timelineMinWidth = Math.max(1150, totalDays * (zoomLevel === 'wide' ? 40 : 22)) + 320

  return (
    <div
      style={
        isFullscreen
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 1050,
              background: '#ffffff',
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }
          : { display: 'flex', flexDirection: 'column', gap: '8px' }
      }
    >
      {/* Legend & Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>
          {isFullscreen && (
            <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)', marginRight: '6px' }}>
              Gantt Timeline — Adjustment & Bug Monitoring
            </span>
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '8px', borderRadius: '3px', background: '#e53935' }} /> Open
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '8px', borderRadius: '3px', background: '#1565d8' }} /> In Progress
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '8px', borderRadius: '3px', background: '#f57c00' }} /> Fixed (Menunggu Verifikasi)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '8px', borderRadius: '3px', background: '#2e7d32' }} /> Verified / Closed
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '2px', height: '12px', background: '#ef4444' }} /> Hari Ini
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'oldest' | 'newest' | 'severity')}
            className="filter-select"
            style={{ fontSize: '11px', padding: '4px 24px 4px 9px' }}
            title="Urutan baris Gantt"
          >
            <option value="oldest">Urutkan: Tanggal Terdahulu</option>
            <option value="newest">Urutkan: Tanggal Terbaru</option>
            <option value="severity">Urutkan: Prioritas Tertinggi</option>
          </select>

          <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '2px', borderRadius: '7px', border: '1px solid var(--border)' }}>
            <button
              type="button"
              onClick={() => setZoomLevel('normal')}
              style={{
                padding: '3px 9px',
                borderRadius: '5px',
                border: 'none',
                background: zoomLevel === 'normal' ? '#ffffff' : 'transparent',
                color: zoomLevel === 'normal' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel('wide')}
              style={{
                padding: '3px 9px',
                borderRadius: '5px',
                border: 'none',
                background: zoomLevel === 'wide' ? '#ffffff' : 'transparent',
                color: zoomLevel === 'wide' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Lebar (Scroll)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '7px',
              border: '1px solid var(--border)',
              background: isFullscreen ? '#e3effd' : '#ffffff',
              color: isFullscreen ? '#0d47a1' : 'var(--text)',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen ? 'Keluar Layar Penuh (Esc)' : 'Layar Penuh'}
          </button>
        </div>
      </div>

      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: '10px',
          background: '#ffffff',
          overflow: 'auto',
          maxHeight: isFullscreen ? 'calc(100vh - 82px)' : '520px',
          flex: isFullscreen ? 1 : undefined,
        }}
      >
        <div style={{ minWidth: `${timelineMinWidth}px` }}>
          {/* Sticky Header */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '320px 1fr',
              background: '#f8fafc',
              borderBottom: '2px solid var(--border)',
              fontSize: '11px',
              fontWeight: 800,
              color: 'var(--text-muted)',
              position: 'sticky',
              top: 0,
              zIndex: 6,
            }}
          >
            <div
              style={{
                padding: '10px 12px',
                borderRight: '1px solid var(--border)',
                position: 'sticky',
                left: 0,
                zIndex: 7,
                background: '#f8fafc',
              }}
            >
              Item Bug / Adjustment / Enhancement
            </div>
              <div style={{ position: 'relative', height: '34px' }}>
                {ticks.map((tk, idx) => (
                  <div
                    key={idx}
                    style={{
                      position: 'absolute',
                      left: `${tk.leftPct}%`,
                      top: 0,
                      bottom: 0,
                      borderLeft: '1px solid #e2e8f0',
                      paddingLeft: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: '10px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tk.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Rows */}
            {sortedBugs.map((bug) => {
              const { segments, days } = buildSegments(bug, todayMs)
              const isDone = bug.status === 'Verified' || bug.status === 'Closed'
              const sevStyle = getSeverityStyle(bug.severity)
              return (
                <div
                  key={bug.id}
                  onClick={() => onSelectBug(bug)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '320px 1fr',
                    borderBottom: '1px solid var(--border)',
                    alignItems: 'center',
                    cursor: 'pointer',
                    background: '#ffffff',
                  }}
                >
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRight: '1px solid var(--border)',
                      overflow: 'hidden',
                      position: 'sticky',
                      left: 0,
                      zIndex: 4,
                      background: '#ffffff',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <span style={{ color: 'var(--primary)', marginRight: '5px' }}>{bug.id}</span>
                        {bug.title}
                      </span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: '9px',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: '8px',
                            background: sevStyle.bg,
                            color: sevStyle.color,
                            border: `1px solid ${sevStyle.border}`,
                          }}
                        >
                          {bug.severity}
                        </span>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: '8px',
                            background: isDone ? '#e8f5e9' : '#f1f5f9',
                            color: isDone ? '#1b5e20' : '#475569',
                          }}
                          title={`Umur / durasi penanganan: ${days} hari`}
                        >
                          {days} hari
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {bug.category} · Dilaporkan {formatDateShort(bug.createdAt)}
                      {isDone && bug.closedAt ? ` · Selesai ${formatDateShort(bug.closedAt)}` : ` · ${bug.status}`}
                    </div>
                  </div>

                  <div style={{ position: 'relative', height: '40px' }}>
                    {ticks.map((tk, idx) => (
                      <div
                        key={idx}
                        style={{
                          position: 'absolute',
                          left: `${tk.leftPct}%`,
                          top: 0,
                          bottom: 0,
                          borderLeft: '1px dashed #eef2f7',
                        }}
                      />
                    ))}
                    {todayPct !== null && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${todayPct}%`,
                          top: 0,
                          bottom: 0,
                          width: '2px',
                          background: '#ef4444',
                          zIndex: 2,
                          opacity: 0.65,
                        }}
                        title="Hari Ini"
                      />
                    )}
                    {segments.map((seg, i) => {
                      const leftPct = Math.max(0, ((seg.startMs - minMs) / totalMs) * 100)
                      const widthPct = Math.max(1.2, ((seg.endMs - seg.startMs) / totalMs) * 100)
                      const isFirst = i === 0
                      const isLast = i === segments.length - 1
                      return (
                        <div
                          key={seg.label + i}
                          style={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                            top: '10px',
                            height: '20px',
                            background: seg.color,
                            borderTopLeftRadius: isFirst ? '6px' : 0,
                            borderBottomLeftRadius: isFirst ? '6px' : 0,
                            borderTopRightRadius: isLast ? '6px' : 0,
                            borderBottomRightRadius: isLast ? '6px' : 0,
                            display: 'flex',
                            alignItems: 'center',
                            paddingLeft: '5px',
                            overflow: 'hidden',
                            zIndex: 1,
                          }}
                          title={`${bug.id} (${seg.label}) · ${days} hari`}
                        >
                          {widthPct > 8 && (
                            <span style={{ fontSize: '9px', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap' }}>
                              {seg.label}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
        </div>
      </div>
    </div>
  )
}
