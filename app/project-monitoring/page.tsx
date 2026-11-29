'use client'

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import PageShell from '@/components/PageShell'
import {
  INITIAL_MILESTONES,
  INITIAL_TASKS,
  MilestoneDef,
  ProjectTask,
  TaskStatus,
  TeamRole,
} from '@/lib/project-monitoring-data'
import {
  loadProjectTasksFromDb,
  upsertProjectTaskToDb,
  deleteProjectTaskFromDb,
  resetProjectTasksInDb,
} from '@/lib/project-monitoring-db'
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Plus,
  Download,
  RotateCcw,
  ExternalLink,
  Pencil,
  Trash2,
  X,
  LayoutList,
  Columns3,
  GanttChartSquare,
  Calendar,
  User,
  Layers,
  Database,
  Copy,
  RefreshCw,
} from 'lucide-react'
import GanttChartView from '@/components/GanttChartView'

const STORAGE_KEY = 'smarttrack_pm_tasks_v1'

const STATUS_OPTIONS: TaskStatus[] = ['To Do', 'In Progress', 'In Review', 'Blocked', 'Done']
const TEAM_OPTIONS: TeamRole[] = ['Frontend', 'Backend', 'Fullstack', 'QA / UAT', 'DevOps / Infra']

function getStatusBadgeStyle(status: TaskStatus): { bg: string; color: string; border: string; dot: string } {
  switch (status) {
    case 'Done':
      return { bg: '#e8f5e9', color: '#1b5e20', border: '#a5d6a7', dot: '#2e7d32' }
    case 'In Progress':
      return { bg: '#e3effd', color: '#0d47a1', border: '#90caf9', dot: '#1565d8' }
    case 'In Review':
      return { bg: '#f3e5f5', color: '#4a148c', border: '#ce93d8', dot: '#7b1fa2' }
    case 'Blocked':
      return { bg: '#ffebee', color: '#b71c1c', border: '#ef9a9a', dot: '#e53935' }
    case 'To Do':
    default:
      return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', dot: '#64748b' }
  }
}

function getMilestoneStatusBadge(status: MilestoneDef['status']): { label: string; bg: string; color: string; border: string } {
  switch (status) {
    case 'Completed':
      return { label: 'Selesai', bg: '#e8f5e9', color: '#1b5e20', border: '#a5d6a7' }
    case 'In Progress':
      return { label: 'Berjalan', bg: '#e3effd', color: '#0d47a1', border: '#90caf9' }
    case 'At Risk':
      return { label: 'At Risk', bg: '#ffebee', color: '#b71c1c', border: '#ef9a9a' }
    case 'Planned':
    default:
      return { label: 'Terjadwal', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' }
  }
}

function formatDateShort(dateStr: string): string {
  if (!dateStr) return '-'
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  const m = parseInt(parts[1], 10) - 1
  return `${parseInt(parts[2], 10)} ${months[m] || parts[1]} ${parts[0]}`
}

export default function ProjectMonitoringPage() {
  const [tasks, setTasks] = useState<ProjectTask[]>(INITIAL_TASKS)
  const [hydrated, setHydrated] = useState(false)
  const [dbSource, setDbSource] = useState<'loading' | 'supabase' | 'local'>('loading')
  const [needsTableSetup, setNeedsTableSetup] = useState(false)
  const [dbError, setDbError] = useState<string | null>(null)
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [sqlCopied, setSqlCopied] = useState(false)
  const progressTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  // Filters & view state
  const [selectedMilestone, setSelectedMilestone] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [teamFilter, setTeamFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'gantt'>('table')

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null)
  const [formState, setFormState] = useState<Omit<ProjectTask, 'id' | 'updatedAt'>>({
    milestoneId: 'ms-2',
    title: '',
    module: 'Dashboard',
    team: 'Frontend',
    pic: '',
    status: 'To Do',
    progress: 0,
    startDate: '2026-08-01',
    targetDate: '2026-08-31',
    mockupPath: '',
    notes: '',
  })

  const fetchFromDatabase = useCallback(async () => {
    setDbSource('loading')
    const res = await loadProjectTasksFromDb()
    if (res.source === 'supabase') {
      setTasks(res.tasks)
      setDbSource('supabase')
      setNeedsTableSetup(false)
      setDbError(null)
    } else {
      // Fallback to localStorage if DB table isn't ready yet
      try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTasks(parsed)
          } else {
            setTasks(res.tasks)
          }
        } else {
          setTasks(res.tasks)
        }
      } catch {
        setTasks(res.tasks)
      }
      setDbSource('local')
      setNeedsTableSetup(res.needsTableSetup)
      setDbError(res.errorMessage || null)
    }
    setHydrated(true)
  }, [])

  // Load tasks from Supabase on mount
  useEffect(() => {
    fetchFromDatabase()
  }, [fetchFromDatabase])

  // Keep localStorage synced as cache
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    } catch {
      // ignore storage errors
    }
  }, [tasks, hydrated])

  const persistTask = useCallback(async (task: ProjectTask) => {
    setSyncState('saving')
    const res = await upsertProjectTaskToDb(task)
    if (res.ok) {
      setSyncState('saved')
      setDbSource('supabase')
      setNeedsTableSetup(false)
      setDbError(null)
    } else {
      setSyncState('error')
      setDbError(res.error || 'Gagal menyimpan ke database')
    }
  }, [])

  // Compute live milestone metrics from tasks
  const milestoneStats = useMemo(() => {
    return INITIAL_MILESTONES.map((ms) => {
      const msTasks = tasks.filter((t) => t.milestoneId === ms.id)
      const total = msTasks.length
      const doneCount = msTasks.filter((t) => t.status === 'Done').length
      const blockedCount = msTasks.filter((t) => t.status === 'Blocked').length
      const inProgressCount = msTasks.filter((t) => t.status === 'In Progress' || t.status === 'In Review').length
      const avgProgress = total > 0 ? Math.round(msTasks.reduce((acc, t) => acc + t.progress, 0) / total) : 0

      let derivedStatus: MilestoneDef['status'] = ms.status
      if (total > 0 && doneCount === total) derivedStatus = 'Completed'
      else if (blockedCount > 0) derivedStatus = 'At Risk'
      else if (inProgressCount > 0 || doneCount > 0) derivedStatus = 'In Progress'
      else derivedStatus = 'Planned'

      return {
        ...ms,
        derivedStatus,
        total,
        doneCount,
        blockedCount,
        inProgressCount,
        avgProgress,
      }
    })
  }, [tasks])

  // Overall KPI stats
  const overallStats = useMemo(() => {
    const total = tasks.length
    const done = tasks.filter((t) => t.status === 'Done').length
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length
    const inReview = tasks.filter((t) => t.status === 'In Review').length
    const blocked = tasks.filter((t) => t.status === 'Blocked').length
    const toDo = tasks.filter((t) => t.status === 'To Do').length
    const avgProgress = total > 0 ? Math.round(tasks.reduce((sum, t) => sum + t.progress, 0) / total) : 0

    const activeMilestone =
      milestoneStats.find((m) => m.derivedStatus === 'At Risk' || m.derivedStatus === 'In Progress') ||
      milestoneStats[milestoneStats.length - 1]

    return { total, done, inProgress, inReview, blocked, toDo, avgProgress, activeMilestone }
  }, [tasks, milestoneStats])

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tasks.filter((t) => {
      if (selectedMilestone !== 'ALL' && t.milestoneId !== selectedMilestone) return false
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false
      if (teamFilter !== 'ALL' && t.team !== teamFilter) return false
      if (q) {
        const match =
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.module.toLowerCase().includes(q) ||
          t.pic.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [tasks, selectedMilestone, statusFilter, teamFilter, searchQuery])

  const handleQuickStatusChange = (taskId: string, newStatus: TaskStatus) => {
    const today = new Date().toISOString().slice(0, 10)
    let updatedTask: ProjectTask | null = null
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t
        let nextProgress = t.progress
        if (newStatus === 'Done') nextProgress = 100
        else if (newStatus === 'To Do' && t.progress === 100) nextProgress = 0
        else if (newStatus === 'In Progress' && t.progress === 0) nextProgress = 25
        else if (newStatus === 'In Review' && t.progress < 80) nextProgress = 85
        updatedTask = { ...t, status: newStatus, progress: nextProgress, updatedAt: today }
        return updatedTask
      })
    )
    if (updatedTask) {
      persistTask(updatedTask)
    }
  }

  const handleQuickProgressChange = (taskId: string, newProgress: number) => {
    const today = new Date().toISOString().slice(0, 10)
    const clamped = Math.max(0, Math.min(100, newProgress))
    let updatedTask: ProjectTask | null = null
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t
        let nextStatus = t.status
        if (clamped === 100) nextStatus = 'Done'
        else if (clamped > 0 && t.status === 'To Do') nextStatus = 'In Progress'
        updatedTask = { ...t, progress: clamped, status: nextStatus, updatedAt: today }
        return updatedTask
      })
    )
    if (updatedTask) {
      const taskToSave = updatedTask
      if (progressTimerRef.current[taskId]) {
        clearTimeout(progressTimerRef.current[taskId])
      }
      progressTimerRef.current[taskId] = setTimeout(() => {
        persistTask(taskToSave)
      }, 400)
    }
  }

  const openAddModal = () => {
    setEditingTask(null)
    setFormState({
      milestoneId: selectedMilestone !== 'ALL' ? selectedMilestone : 'ms-2',
      title: '',
      module: 'Dashboard',
      team: 'Frontend',
      pic: '',
      status: 'To Do',
      progress: 0,
      startDate: new Date().toISOString().slice(0, 10),
      targetDate: '2026-08-31',
      mockupPath: '',
      notes: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (task: ProjectTask) => {
    setEditingTask(task)
    setFormState({
      milestoneId: task.milestoneId,
      title: task.title,
      module: task.module,
      team: task.team,
      pic: task.pic,
      status: task.status,
      progress: task.progress,
      startDate: task.startDate || task.targetDate,
      targetDate: task.targetDate,
      mockupPath: task.mockupPath || '',
      notes: task.notes,
    })
    setModalOpen(true)
  }

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formState.title.trim()) return
    const today = new Date().toISOString().slice(0, 10)

    let savedTask: ProjectTask
    if (editingTask) {
      savedTask = {
        ...editingTask,
        ...formState,
        mockupPath: formState.mockupPath?.trim() || undefined,
        updatedAt: today,
      }
      setTasks((prev) => prev.map((t) => (t.id === editingTask.id ? savedTask : t)))
    } else {
      const msNum = formState.milestoneId.replace('ms-', '')
      const existingInMs = tasks.filter((t) => t.milestoneId === formState.milestoneId).length
      const newId = `ST-${msNum}${String(existingInMs + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`
      savedTask = {
        id: newId,
        ...formState,
        pic: formState.pic.trim() || 'Tim IT',
        mockupPath: formState.mockupPath?.trim() || undefined,
        updatedAt: today,
      }
      setTasks((prev) => [savedTask, ...prev])
    }
    setModalOpen(false)
    await persistTask(savedTask)
  }

  const handleDeleteTask = async (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId))
    setModalOpen(false)
    setSyncState('saving')
    const res = await deleteProjectTaskFromDb(taskId)
    if (res.ok) setSyncState('saved')
    else {
      setSyncState('error')
      setDbError(res.error || 'Gagal menghapus dari database')
    }
  }

  const handleResetDefault = async () => {
    setTasks(INITIAL_TASKS)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
    setSyncState('saving')
    const res = await resetProjectTasksInDb()
    if (res.ok) {
      setSyncState('saved')
      setDbSource('supabase')
    } else {
      setSyncState('error')
      setDbError(res.error || 'Gagal reset database')
    }
  }

  const handleExportCsv = () => {
    const headers = ['ID', 'Milestone', 'Task', 'Module', 'Team', 'PIC', 'Status', 'Progress (%)', 'Target Date', 'Mockup Route', 'Notes', 'Updated At']
    const rows = filteredTasks.map((t) => {
      const ms = INITIAL_MILESTONES.find((m) => m.id === t.milestoneId)
      return [
        t.id,
        ms ? `${ms.code} - ${ms.title}` : t.milestoneId,
        t.title,
        t.module,
        t.team,
        t.pic,
        t.status,
        String(t.progress),
        t.targetDate,
        t.mockupPath || '',
        t.notes,
        t.updatedAt,
      ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
    })
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `smarttrack-project-monitoring-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const setupSql = `create table if not exists public.project_monitoring_tasks (
  id text primary key,
  milestone_id text not null,
  title text not null,
  module text not null default 'Dashboard',
  team text not null default 'Frontend',
  pic text not null default 'Tim IT',
  status text not null default 'To Do',
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  target_date text not null,
  mockup_path text,
  notes text not null default '',
  updated_at text not null,
  created_at timestamptz not null default now()
);
alter table public.project_monitoring_tasks enable row level security;
drop policy if exists "Allow full access to project_monitoring_tasks" on public.project_monitoring_tasks;
create policy "Allow full access to project_monitoring_tasks" on public.project_monitoring_tasks for all using (true) with check (true);`

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(setupSql)
      setSqlCopied(true)
      setTimeout(() => setSqlCopied(false), 2500)
    } catch {
      // ignore clipboard errors
    }
  }

  const topbarExtra = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '5px 10px',
          borderRadius: '16px',
          fontSize: '11px',
          fontWeight: 700,
          background:
            dbSource === 'supabase'
              ? '#e8f5e9'
              : dbSource === 'loading'
              ? '#e3effd'
              : '#fff3e0',
          color:
            dbSource === 'supabase'
              ? '#1b5e20'
              : dbSource === 'loading'
              ? '#0d47a1'
              : '#e65100',
          border: `1px solid ${
            dbSource === 'supabase'
              ? '#a5d6a7'
              : dbSource === 'loading'
              ? '#90caf9'
              : '#ffcc80'
          }`,
        }}
        title={dbError || 'Status koneksi database Supabase'}
      >
        <Database size={12} />
        {syncState === 'saving'
          ? 'Menyimpan ke DB...'
          : dbSource === 'loading'
          ? 'Memuat DB...'
          : dbSource === 'supabase'
          ? syncState === 'saved'
            ? 'Tersimpan di DB'
            : 'Database Terhubung'
          : 'Mode Lokal'}
      </span>
      <button
        type="button"
        onClick={handleExportCsv}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 12px',
          borderRadius: '8px',
          border: '1px solid var(--border)',
          background: '#ffffff',
          color: 'var(--text)',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <Download size={14} />
        Export CSV
      </button>
      <button
        type="button"
        onClick={handleResetDefault}
        title="Kembalikan data ke template awal"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 10px',
          borderRadius: '8px',
          border: '1px solid var(--border)',
          background: '#f8fafc',
          color: 'var(--text-muted)',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <RotateCcw size={13} />
        Reset
      </button>
      <button
        type="button"
        onClick={openAddModal}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 13px',
          borderRadius: '8px',
          border: 'none',
          background: 'var(--primary)',
          color: '#ffffff',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
          boxShadow: '0 2px 6px rgba(21, 101, 216, 0.25)',
        }}
      >
        <Plus size={14} />
        Tambah Task
      </button>
    </div>
  )

  return (
    <PageShell
      title="Monitoring Proyek IT"
      subtitle="Pelacakan progres pengembangan produksi SmartTrack per Milestone"
      icon={<FolderKanban size={18} />}
      iconVariant="default"
      topbarExtra={topbarExtra}
    >
      {needsTableSetup && (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fcd34d',
            borderRadius: 'var(--radius)',
            padding: '12px 14px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '12px', color: '#92400e' }}>
            <strong>Tabel database belum dibuat di Supabase:</strong> Jalankan SQL pada{' '}
            <code>supabase/project_monitoring_tasks.sql</code> di Supabase SQL Editor agar semua perubahan tersimpan permanen di database.
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handleCopySql}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '7px',
                border: '1px solid #f59e0b',
                background: '#ffffff',
                color: '#92400e',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Copy size={12} />
              {sqlCopied ? 'SQL Disalin!' : 'Salin SQL Setup'}
            </button>
            <button
              type="button"
              onClick={fetchFromDatabase}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '7px',
                border: 'none',
                background: '#d97706',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={12} />
              Coba Sambungkan Ulang
            </button>
          </div>
        </div>
      )}
      {/* ── 1. OVERALL KPI SUMMARY ROW ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '12px',
        }}
      >
        {/* KPI 1: Overall Progress */}
        <div
          className="container-panel-line"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '14px 16px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Progres Keseluruhan
            </span>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)', padding: '2px 8px', borderRadius: '12px' }}>
              {overallStats.done} / {overallStats.total} Selesai
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '8px' }}>
            <span style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text)' }}>{overallStats.avgProgress}%</span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>rata-rata bobot task</span>
          </div>
          <div style={{ width: '100%', height: '7px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${overallStats.avgProgress}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #1565d8, #00897b)',
                borderRadius: '99px',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>

        {/* KPI 2: Active Milestone */}
        <div
          className="container-panel-line"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '14px 16px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Fokus Milestone Aktif
            </span>
            <Clock size={14} style={{ color: 'var(--primary)' }} />
          </div>
          <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text)', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {overallStats.activeMilestone?.code}: {overallStats.activeMilestone?.title}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
            <span>Target: {formatDateShort(overallStats.activeMilestone?.targetDate || '')}</span>
            <span style={{ color: 'var(--primary)', fontWeight: 800 }}>{overallStats.activeMilestone?.avgProgress}%</span>
          </div>
        </div>

        {/* KPI 3: Status Breakdown */}
        <div
          className="container-panel-line"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '14px 16px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Distribusi Status
            </span>
            <Layers size={14} style={{ color: '#5e35b1' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px', fontSize: '11px', fontWeight: 700 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', borderRadius: '6px', background: '#e3effd', color: '#0d47a1' }}>
              <span>In Progress</span>
              <span>{overallStats.inProgress}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', borderRadius: '6px', background: '#f3e5f5', color: '#4a148c' }}>
              <span>In Review</span>
              <span>{overallStats.inReview}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', borderRadius: '6px', background: '#e8f5e9', color: '#1b5e20' }}>
              <span>Done</span>
              <span>{overallStats.done}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', borderRadius: '6px', background: '#f1f5f9', color: '#475569' }}>
              <span>To Do</span>
              <span>{overallStats.toDo}</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Blockers / At Risk */}
        <div
          className="container-panel-line"
          style={{
            background: overallStats.blocked > 0 ? '#fff5f5' : 'var(--surface)',
            border: `1px solid ${overallStats.blocked > 0 ? '#fecaca' : 'var(--border)'}`,
            borderRadius: 'var(--radius)',
            padding: '14px 16px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: overallStats.blocked > 0 ? '#b71c1c' : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Kendala / Blocker
            </span>
            {overallStats.blocked > 0 ? (
              <AlertTriangle size={15} style={{ color: '#e53935' }} />
            ) : (
              <CheckCircle2 size={15} style={{ color: '#2e7d32' }} />
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '26px', fontWeight: 800, color: overallStats.blocked > 0 ? '#b71c1c' : '#2e7d32' }}>
              {overallStats.blocked}
            </span>
            <span style={{ fontSize: '11px', fontWeight: 600, color: overallStats.blocked > 0 ? '#991b1b' : 'var(--text-muted)' }}>
              {overallStats.blocked > 0 ? 'task butuh eskalasi' : 'tidak ada blocker aktif'}
            </span>
          </div>
          {overallStats.blocked > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedMilestone('ALL')
                setStatusFilter('Blocked')
              }}
              style={{
                marginTop: '8px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#b71c1c',
                background: '#fee2e2',
                border: '1px solid #fca5a5',
                borderRadius: '6px',
                padding: '3px 8px',
                cursor: 'pointer',
              }}
            >
              Lihat Task Blocked →
            </button>
          )}
        </div>
      </div>

      {/* ── 2. MILESTONE ROADMAP SELECTOR (DIVIDED PER MILESTONE) ── */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '14px 16px',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text)' }}>
              Roadmap Pengembangan per Milestone
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
              Klik kartu milestone untuk memfilter daftar pekerjaan di bawah
            </div>
          </div>
          {selectedMilestone !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedMilestone('ALL')}
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--primary)',
                background: 'var(--primary-light)',
                border: '1px solid #90caf9',
                borderRadius: '6px',
                padding: '4px 10px',
                cursor: 'pointer',
              }}
            >
              Tampilkan Semua Milestone
            </button>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '10px',
          }}
        >
          {milestoneStats.map((ms) => {
            const isSelected = selectedMilestone === ms.id
            const badge = getMilestoneStatusBadge(ms.derivedStatus)
            return (
              <button
                key={ms.id}
                type="button"
                onClick={() => setSelectedMilestone(isSelected ? 'ALL' : ms.id)}
                style={{
                  textAlign: 'left',
                  padding: '12px 13px',
                  borderRadius: '10px',
                  border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border)',
                  background: isSelected ? '#f4f8ff' : '#ffffff',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  boxShadow: isSelected ? '0 3px 10px rgba(21, 101, 216, 0.12)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: isSelected ? 'var(--primary)' : 'var(--text-muted)' }}>
                    {ms.code}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '10px',
                      background: badge.bg,
                      color: badge.color,
                      border: `1px solid ${badge.border}`,
                    }}
                  >
                    {badge.label}
                  </span>
                </div>

                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text)', lineHeight: 1.3 }}>
                  {ms.title}
                </div>

                <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35, flex: 1 }}>
                  {ms.description}
                </div>

                <div style={{ marginTop: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {ms.doneCount}/{ms.total} Task
                    </span>
                    <span style={{ color: ms.avgProgress === 100 ? '#2e7d32' : 'var(--primary)' }}>
                      {ms.avgProgress}%
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${ms.avgProgress}%`,
                        height: '100%',
                        background:
                          ms.derivedStatus === 'Completed'
                            ? '#2e7d32'
                            : ms.derivedStatus === 'At Risk'
                            ? '#e53935'
                            : 'var(--primary)',
                        borderRadius: '99px',
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600, marginTop: '2px' }}>
                  <span>{ms.lead}</span>
                  <span>Target: {formatDateShort(ms.targetDate)}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 3. FILTER BAR & TASK WORKSPACE ── */}
      <div
        className="container-panel-line"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '14px 16px',
          boxShadow: 'var(--shadow)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {/* Filter Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', flex: 1 }}>
            <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 240px', maxWidth: '340px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari ID, nama task, PIC, atau catatan..."
                style={{
                  width: '100%',
                  padding: '6px 10px 6px 30px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: '#f8fafc',
                  fontSize: '12px',
                  color: 'var(--text)',
                  outline: 'none',
                }}
              />
            </div>

            <select
              className="filter-select"
              value={selectedMilestone}
              onChange={(e) => setSelectedMilestone(e.target.value)}
            >
              <option value="ALL">Semua Milestone</option>
              {INITIAL_MILESTONES.map((ms) => (
                <option key={ms.id} value={ms.id}>
                  {ms.code}: {ms.title}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
            >
              <option value="ALL">Semua Tim</option>
              {TEAM_OPTIONS.map((tm) => (
                <option key={tm} value={tm}>
                  {tm}
                </option>
              ))}
            </select>
          </div>

          {/* View Mode Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: '#f1f5f9',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'table' ? '#ffffff' : 'transparent',
                color: viewMode === 'table' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <LayoutList size={13} />
              Tabel ({filteredTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'kanban' ? '#ffffff' : 'transparent',
                color: viewMode === 'kanban' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: viewMode === 'kanban' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <Columns3 size={13} />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('gantt')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'gantt' ? '#ffffff' : 'transparent',
                color: viewMode === 'gantt' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: viewMode === 'gantt' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <GanttChartSquare size={13} />
              Gantt
            </button>
          </div>
        </div>

        {/* ── VIEW 1: TABLE ── */}
        {viewMode === 'table' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid var(--border)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11px' }}>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>ID & Milestone</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>Deliverable / Task</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>Tim & PIC</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>Status</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800, minWidth: '130px' }}>Progres</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>Target</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800 }}>Mockup</th>
                  <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
                      Tidak ada task yang sesuai dengan filter aktif.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const ms = INITIAL_MILESTONES.find((m) => m.id === task.milestoneId)
                    const badge = getStatusBadgeStyle(task.status)
                    return (
                      <tr
                        key={task.id}
                        style={{
                          borderBottom: '1px solid var(--border)',
                          background: task.status === 'Blocked' ? '#fffafa' : '#ffffff',
                        }}
                      >
                        <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 800, color: 'var(--text)' }}>{task.id}</div>
                          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--primary)' }}>
                            {ms?.code || task.milestoneId}
                          </div>
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top', maxWidth: '340px' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '2px' }}>{task.title}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                            <span style={{ fontWeight: 700, color: '#475569' }}>[{task.module}]</span> {task.notes}
                          </div>
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text)' }}>{task.pic}</div>
                          <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>{task.team}</div>
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top' }}>
                          <select
                            value={task.status}
                            onChange={(e) => handleQuickStatusChange(task.id, e.target.value as TaskStatus)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '12px',
                              border: `1px solid ${badge.border}`,
                              background: badge.bg,
                              color: badge.color,
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              outline: 'none',
                            }}
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={task.progress}
                              onChange={(e) => handleQuickProgressChange(task.id, Number(e.target.value))}
                              style={{ width: '76px', accentColor: badge.dot, cursor: 'pointer' }}
                            />
                            <span style={{ fontWeight: 800, fontSize: '11px', color: 'var(--text)', minWidth: '32px' }}>
                              {task.progress}%
                            </span>
                          </div>
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          {formatDateShort(task.targetDate)}
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                          {task.mockupPath ? (
                            <Link
                              href={task.mockupPath}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                color: 'var(--primary)',
                                background: 'var(--primary-light)',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                textDecoration: 'none',
                              }}
                            >
                              Buka
                              <ExternalLink size={11} />
                            </Link>
                          ) : (
                            <span style={{ fontSize: '11px', color: '#94a3b8' }}>—</span>
                          )}
                        </td>

                        <td style={{ padding: '10px', verticalAlign: 'top', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            title="Edit detail task"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid var(--border)',
                              background: '#f8fafc',
                              color: 'var(--text)',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ── VIEW 2: KANBAN ── */}
        {viewMode === 'kanban' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(220px, 1fr))',
              gap: '10px',
              overflowX: 'auto',
              paddingBottom: '4px',
            }}
          >
            {STATUS_OPTIONS.map((colStatus) => {
              const colTasks = filteredTasks.filter((t) => t.status === colStatus)
              const badge = getStatusBadgeStyle(colStatus)
              return (
                <div
                  key={colStatus}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    minHeight: '320px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800, color: badge.color }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: badge.dot }} />
                      {colStatus}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 800, padding: '1px 7px', borderRadius: '10px', background: '#ffffff', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                      {colTasks.length}
                    </span>
                  </div>

                  {colTasks.map((task) => {
                    const ms = INITIAL_MILESTONES.find((m) => m.id === task.milestoneId)
                    return (
                      <div
                        key={task.id}
                        style={{
                          background: '#ffffff',
                          border: `1px solid ${task.status === 'Blocked' ? '#fca5a5' : 'var(--border)'}`,
                          borderRadius: '8px',
                          padding: '10px',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--primary)' }}>
                            {task.id} · {ms?.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                            title="Edit task"
                          >
                            <Pencil size={12} />
                          </button>
                        </div>

                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)', lineHeight: 1.3 }}>
                          {task.title}
                        </div>

                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                          {task.notes}
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 700, marginBottom: '3px' }}>
                            <span style={{ color: 'var(--text-muted)' }}>{task.team}</span>
                            <span style={{ color: 'var(--text)' }}>{task.progress}%</span>
                          </div>
                          <div style={{ width: '100%', height: '5px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                            <div style={{ width: `${task.progress}%`, height: '100%', background: badge.dot }} />
                          </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', color: 'var(--text-muted)', paddingTop: '4px', borderTop: '1px dashed var(--border)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                            <User size={10} /> {task.pic}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                            <Calendar size={10} /> {formatDateShort(task.targetDate)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}

        {/* ── VIEW 3: GANTT CHART ── */}
        {viewMode === 'gantt' && (
          <GanttChartView
            milestones={INITIAL_MILESTONES}
            tasks={filteredTasks}
            onSelectTask={openEditModal}
          />
        )}
      </div>

      {/* ── ADD / EDIT TASK MODAL ── */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '540px',
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '14px 18px',
                borderBottom: '1px solid var(--border)',
                background: '#f8fafc',
              }}
            >
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>
                {editingTask ? `Edit Task (${editingTask.id})` : 'Tambah Deliverable / Task Baru'}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveModal} style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Judul Task / Deliverable *
                </label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  placeholder="Contoh: Integrasi API Peta Playback"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Milestone
                  </label>
                  <select
                    value={formState.milestoneId}
                    onChange={(e) => setFormState({ ...formState, milestoneId: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  >
                    {INITIAL_MILESTONES.map((ms) => (
                      <option key={ms.id} value={ms.id}>
                        {ms.code}: {ms.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Modul
                  </label>
                  <input
                    type="text"
                    value={formState.module}
                    onChange={(e) => setFormState({ ...formState, module: e.target.value })}
                    placeholder="Dashboard / Laporan / Engine"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Tim IT
                  </label>
                  <select
                    value={formState.team}
                    onChange={(e) => setFormState({ ...formState, team: e.target.value as TeamRole })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  >
                    {TEAM_OPTIONS.map((tm) => (
                      <option key={tm} value={tm}>
                        {tm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    PIC (Person In Charge)
                  </label>
                  <input
                    type="text"
                    value={formState.pic}
                    onChange={(e) => setFormState({ ...formState, pic: e.target.value })}
                    placeholder="Nama developer / QA"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Status
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value as TaskStatus })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Progres (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.progress}
                    onChange={(e) => setFormState({ ...formState, progress: Math.max(0, Math.min(100, Number(e.target.value))) })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Mulai
                  </label>
                  <input
                    type="date"
                    value={formState.startDate}
                    onChange={(e) => setFormState({ ...formState, startDate: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Target Selesai
                  </label>
                  <input
                    type="date"
                    value={formState.targetDate}
                    onChange={(e) => setFormState({ ...formState, targetDate: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Route Mockup Referensi (Opsional)
                </label>
                <input
                  type="text"
                  value={formState.mockupPath || ''}
                  onChange={(e) => setFormState({ ...formState, mockupPath: e.target.value })}
                  placeholder="Contoh: /reports atau /utilization"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Catatan / Blocker
                </label>
                <textarea
                  rows={3}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder="Catatan progres dari tim IT atau kendala yang perlu ditindaklanjuti..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                {editingTask ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(editingTask.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #fecaca',
                      background: '#fff5f5',
                      color: '#b71c1c',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={13} />
                    Hapus
                  </button>
                ) : (
                  <div />
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: '#ffffff',
                      color: 'var(--text)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    style={{
                      padding: '7px 16px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'var(--primary)',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageShell>
  )
}
