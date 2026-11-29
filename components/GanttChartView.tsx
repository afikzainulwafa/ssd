'use client'

import React, { useMemo } from 'react'
import { MilestoneDef, ProjectTask, TaskStatus } from '@/lib/project-monitoring-data'

interface GanttChartViewProps {
  milestones: MilestoneDef[]
  tasks: ProjectTask[]
  onSelectTask: (task: ProjectTask) => void
}

function parseDateMs(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00')
  return isNaN(d.getTime()) ? Date.now() : d.getTime()
}

function getStatusColor(status: TaskStatus): { bar: string; bg: string; text: string } {
  switch (status) {
    case 'Done':
      return { bar: '#2e7d32', bg: '#a5d6a7', text: '#1b5e20' }
    case 'In Progress':
      return { bar: '#1565d8', bg: '#90caf9', text: '#0d47a1' }
    case 'In Review':
      return { bar: '#7b1fa2', bg: '#ce93d8', text: '#4a148c' }
    case 'Blocked':
      return { bar: '#e53935', bg: '#ef9a9a', text: '#b71c1c' }
    case 'To Do':
    default:
      return { bar: '#64748b', bg: '#cbd5e1', text: '#334155' }
  }
}

export default function GanttChartView({ milestones, tasks, onSelectTask }: GanttChartViewProps) {
  const { minMs, maxMs, totalMs, months, todayPct } = useMemo(() => {
    const allDates: number[] = []
    milestones.forEach((m) => {
      allDates.push(parseDateMs(m.startDate), parseDateMs(m.targetDate))
    })
    tasks.forEach((t) => {
      allDates.push(parseDateMs(t.startDate || t.targetDate), parseDateMs(t.targetDate))
    })

    const rawMin = allDates.length ? Math.min(...allDates) : Date.now()
    const rawMax = allDates.length ? Math.max(...allDates) : Date.now() + 86400000 * 30

    const startD = new Date(rawMin)
    startD.setDate(1)
    const endD = new Date(rawMax)
    endD.setMonth(endD.getMonth() + 1, 0)

    const min = startD.getTime()
    const max = endD.getTime()
    const total = Math.max(86400000, max - min)

    const monthList: Array<{ label: string; leftPct: number; widthPct: number }> = []
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const cur = new Date(startD.getTime())
    while (cur.getTime() <= max) {
      const mStart = cur.getTime()
      const nextM = new Date(cur.getFullYear(), cur.getMonth() + 1, 1)
      const mEnd = Math.min(nextM.getTime() - 1, max)
      monthList.push({
        label: `${monthNames[cur.getMonth()]} ${cur.getFullYear()}`,
        leftPct: ((mStart - min) / total) * 100,
        widthPct: ((mEnd - mStart) / total) * 100,
      })
      cur.setMonth(cur.getMonth() + 1, 1)
    }

    const nowMs = Date.now()
    const tPct = nowMs >= min && nowMs <= max ? ((nowMs - min) / total) * 100 : null

    return { minMs: min, maxMs: max, totalMs: total, months: monthList, todayPct: tPct }
  }, [milestones, tasks])

  const grouped = useMemo(() => {
    return milestones
      .map((ms) => ({
        milestone: ms,
        tasks: tasks.filter((t) => t.milestoneId === ms.id),
      }))
      .filter((g) => g.tasks.length > 0)
  }, [milestones, tasks])

  if (tasks.length === 0) {
    return (
      <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
        Tidak ada task untuk ditampilkan pada Gantt Chart.
      </div>
    )
  }

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden', background: '#ffffff' }}>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: '860px' }}>
          {/* Header Row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '290px 1fr',
              background: '#f8fafc',
              borderBottom: '2px solid var(--border)',
              fontSize: '11px',
              fontWeight: 800,
              color: 'var(--text-muted)',
            }}
          >
            <div style={{ padding: '10px 12px', borderRight: '1px solid var(--border)' }}>
              Milestone / Deliverable
            </div>
            <div style={{ position: 'relative', height: '36px' }}>
              {months.map((m, idx) => (
                <div
                  key={m.label + idx}
                  style={{
                    position: 'absolute',
                    left: `${m.leftPct}%`,
                    width: `${m.widthPct}%`,
                    top: 0,
                    bottom: 0,
                    borderRight: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {m.label}
                </div>
              ))}
            </div>
          </div>

          {/* Body */}
          {grouped.map(({ milestone, tasks: msTasks }) => {
            const msStart = parseDateMs(milestone.startDate)
            const msEnd = parseDateMs(milestone.targetDate)
            const msLeft = Math.max(0, ((msStart - minMs) / totalMs) * 100)
            const msWidth = Math.max(2, ((msEnd - msStart) / totalMs) * 100)

            return (
              <div key={milestone.id}>
                {/* Milestone Summary Row */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '290px 1fr',
                    background: '#f1f5f9',
                    borderBottom: '1px solid var(--border)',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ padding: '8px 12px', borderRight: '1px solid var(--border)', fontSize: '12px', fontWeight: 800, color: 'var(--text)' }}>
                    {milestone.code}: {milestone.title}
                  </div>
                  <div style={{ position: 'relative', height: '32px' }}>
                    {months.map((m, idx) => (
                      <div
                        key={idx}
                        style={{
                          position: 'absolute',
                          left: `${m.leftPct}%`,
                          width: `${m.widthPct}%`,
                          top: 0,
                          bottom: 0,
                          borderRight: '1px dashed #e2e8f0',
                        }}
                      />
                    ))}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${msLeft}%`,
                        width: `${Math.min(100 - msLeft, msWidth)}%`,
                        top: '11px',
                        height: '10px',
                        background: '#1e293b',
                        borderRadius: '4px',
                        opacity: 0.75,
                      }}
                      title={`${milestone.code} (${milestone.startDate} → ${milestone.targetDate})`}
                    />
                  </div>
                </div>

                {/* Task Rows */}
                {msTasks.map((task) => {
                  const tStart = parseDateMs(task.startDate || task.targetDate)
                  const tEnd = Math.max(tStart + 86400000, parseDateMs(task.targetDate))
                  const leftPct = Math.max(0, ((tStart - minMs) / totalMs) * 100)
                  const widthPct = Math.max(1.8, ((tEnd - tStart) / totalMs) * 100)
                  const colors = getStatusColor(task.status)

                  return (
                    <div
                      key={task.id}
                      onClick={() => onSelectTask(task)}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '290px 1fr',
                        borderBottom: '1px solid var(--border)',
                        alignItems: 'center',
                        cursor: 'pointer',
                        background: '#ffffff',
                      }}
                    >
                      <div
                        style={{
                          padding: '8px 12px 8px 20px',
                          borderRight: '1px solid var(--border)',
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <span style={{ color: 'var(--primary)', marginRight: '5px' }}>{task.id}</span>
                          {task.title}
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {task.pic} · {task.progress}%
                        </div>
                      </div>

                      <div style={{ position: 'relative', height: '38px' }}>
                        {months.map((m, idx) => (
                          <div
                            key={idx}
                            style={{
                              position: 'absolute',
                              left: `${m.leftPct}%`,
                              width: `${m.widthPct}%`,
                              top: 0,
                              bottom: 0,
                              borderRight: '1px dashed #eef2f7',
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
                        <div
                          style={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                            top: '9px',
                            height: '20px',
                            background: colors.bg,
                            borderRadius: '6px',
                            overflow: 'hidden',
                            border: `1px solid ${colors.bar}`,
                            display: 'flex',
                            alignItems: 'center',
                          }}
                          title={`${task.title} (${task.startDate} → ${task.targetDate}) — ${task.progress}%`}
                        >
                          <div
                            style={{
                              width: `${task.progress}%`,
                              height: '100%',
                              background: colors.bar,
                              transition: 'width 0.25s ease',
                            }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              left: '6px',
                              fontSize: '10px',
                              fontWeight: 800,
                              color: task.progress > 40 ? '#ffffff' : colors.text,
                              whiteSpace: 'nowrap',
                              textShadow: task.progress > 40 ? '0 1px 2px rgba(0,0,0,0.35)' : 'none',
                            }}
                          >
                            {task.progress}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
