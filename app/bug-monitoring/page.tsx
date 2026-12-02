'use client'

import React, { useState, useMemo, useEffect, useCallback } from 'react'
import PageShell from '@/components/PageShell'
import { INITIAL_MILESTONES } from '@/lib/project-monitoring-data'
import {
  INITIAL_BUGS,
  ProjectBug,
  IssueCategory,
  BugStatus,
  BugSeverity,
  loadBugsFromDb,
  upsertBugToDb,
  deleteBugFromDb,
  compressImageToDataUrl,
  applyBugStatusTimestamps,
} from '@/lib/bug-monitoring-db'
import BugGanttChartView from '@/components/BugGanttChartView'
import {
  Bug,
  Plus,
  Search,
  Database,
  Pencil,
  Trash2,
  X,
  Upload,
  Image as ImageIcon,
  RefreshCw,
  LayoutList,
  GanttChartSquare,
  Info,
} from 'lucide-react'

const STORAGE_KEY = 'smarttrack_bugs_v2'
const CATEGORY_OPTIONS: IssueCategory[] = ['Bug', 'Adjustment', 'Enhancement']
const STATUS_OPTIONS: BugStatus[] = ['Open', 'In Progress', 'Fixed', 'Verified', 'Closed']
const SEVERITY_OPTIONS: BugSeverity[] = ['Critical', 'High', 'Medium', 'Low']

function getCategoryStyle(category: IssueCategory): { bg: string; color: string; border: string } {
  switch (category) {
    case 'Bug':
      return { bg: '#ffebee', color: '#c62828', border: '#ef9a9a' }
    case 'Adjustment':
      return { bg: '#fff3e0', color: '#e65100', border: '#ffcc80' }
    case 'Enhancement':
      return { bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' }
  }
}

function getBugStatusStyle(status: BugStatus): { bg: string; color: string; border: string } {
  switch (status) {
    case 'Open':
      return { bg: '#ffebee', color: '#b71c1c', border: '#ef9a9a' }
    case 'In Progress':
      return { bg: '#e3effd', color: '#0d47a1', border: '#90caf9' }
    case 'Fixed':
      return { bg: '#fff3e0', color: '#e65100', border: '#ffcc80' }
    case 'Verified':
      return { bg: '#e8f5e9', color: '#1b5e20', border: '#a5d6a7' }
    case 'Closed':
    default:
      return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' }
  }
}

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

export default function BugMonitoringPage() {
  const [bugs, setBugs] = useState<ProjectBug[]>(INITIAL_BUGS)
  const [hydrated, setHydrated] = useState(false)
  const [dbSource, setDbSource] = useState<'loading' | 'supabase' | 'local'>('loading')
  const [needsTableSetup, setNeedsTableSetup] = useState(false)
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | IssueCategory>('ALL')
  const [milestoneFilter, setMilestoneFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [severityFilter, setSeverityFilter] = useState('ALL')
  const [viewMode, setViewMode] = useState<'table' | 'gantt'>('table')
  const [missingLifecycleCols, setMissingLifecycleCols] = useState(false)
  const [sortKey, setSortKey] = useState<'id' | 'category' | 'title' | 'photo' | 'reporter' | 'pic' | 'createdAt' | 'severity' | 'status'>('createdAt')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  // Modal & Lightbox
  const [modalOpen, setModalOpen] = useState(false)
  const [showPriorityInfo, setShowPriorityInfo] = useState(false)
  const [editingBug, setEditingBug] = useState<ProjectBug | null>(null)
  const [lightboxData, setLightboxData] = useState<{ title: string; before: string[]; after: string[] } | null>(null)
  const [pasteTarget, setPasteTarget] = useState<'before' | 'after'>('before')
  const [uploadingPhoto, setUploadingPhoto] = useState<'before' | 'after' | null>(null)

  const [formState, setFormState] = useState<Omit<ProjectBug, 'id' | 'updatedAt'>>({
    title: '',
    category: 'Bug',
    milestoneId: 'ms-3',
    module: 'Dashboard',
    severity: 'Medium',
    status: 'Open',
    reporter: '',
    pic: '',
    photoData: undefined,
    photosBefore: [],
    photosAfter: [],
    notes: '',
    createdAt: new Date().toISOString().slice(0, 10),
    inProgressAt: '',
    fixedAt: '',
    closedAt: '',
  })

  const fetchBugs = useCallback(async () => {
    setDbSource('loading')
    const res = await loadBugsFromDb()
    if (res.source === 'supabase') {
      setBugs(res.bugs)
      setDbSource('supabase')
      setNeedsTableSetup(false)
    } else {
      try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) setBugs(parsed)
          else setBugs(res.bugs)
        } else {
          setBugs(res.bugs)
        }
      } catch {
        setBugs(res.bugs)
      }
      setDbSource('local')
      setNeedsTableSetup(res.needsTableSetup)
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    fetchBugs()
  }, [fetchBugs])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bugs))
    } catch {
      // ignore
    }
  }, [bugs, hydrated])

  const stats = useMemo(() => {
    return {
      total: bugs.length,
      bugCount: bugs.filter((b) => b.category === 'Bug').length,
      adjCount: bugs.filter((b) => b.category === 'Adjustment').length,
      enhCount: bugs.filter((b) => b.category === 'Enhancement').length,
      open: bugs.filter((b) => b.status === 'Open').length,
      inProgress: bugs.filter((b) => b.status === 'In Progress').length,
      fixedOrVerified: bugs.filter((b) => b.status === 'Fixed' || b.status === 'Verified' || b.status === 'Closed').length,
    }
  }, [bugs])

  const filteredBugs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return bugs.filter((b) => {
      if (categoryFilter !== 'ALL' && b.category !== categoryFilter) return false
      if (milestoneFilter !== 'ALL' && b.milestoneId !== milestoneFilter) return false
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false
      if (severityFilter !== 'ALL' && b.severity !== severityFilter) return false
      if (q) {
        const match =
          b.id.toLowerCase().includes(q) ||
          b.title.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q) ||
          b.reporter.toLowerCase().includes(q) ||
          b.pic.toLowerCase().includes(q) ||
          b.module.toLowerCase().includes(q) ||
          b.notes.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [bugs, searchQuery, categoryFilter, milestoneFilter, statusFilter, severityFilter])

  const handleToggleSort = (key: typeof sortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'createdAt' || key === 'severity' || key === 'photo' ? 'desc' : 'asc')
    }
  }

  const sortedBugs = useMemo(() => {
    const sevWeight: Record<BugSeverity, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 }
    const statusWeight: Record<BugStatus, number> = { Open: 1, 'In Progress': 2, Fixed: 3, Verified: 4, Closed: 5 }
    const photoCount = (b: ProjectBug) =>
      (b.photosBefore?.length ?? (b.photoData ? 1 : 0)) + (b.photosAfter?.length ?? 0)

    const list = [...filteredBugs]
    list.sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'id':
          cmp = a.id.localeCompare(b.id)
          break
        case 'category':
          cmp = (a.category || 'Bug').localeCompare(b.category || 'Bug')
          break
        case 'title':
          cmp = a.title.localeCompare(b.title)
          break
        case 'photo':
          cmp = photoCount(a) - photoCount(b)
          break
        case 'reporter':
          cmp = a.reporter.localeCompare(b.reporter)
          break
        case 'pic':
          cmp = a.pic.localeCompare(b.pic)
          break
        case 'createdAt':
          cmp = a.createdAt.localeCompare(b.createdAt)
          break
        case 'severity':
          cmp = (sevWeight[a.severity] || 0) - (sevWeight[b.severity] || 0)
          break
        case 'status':
          cmp = (statusWeight[a.status] || 0) - (statusWeight[b.status] || 0)
          break
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
    return list
  }, [filteredBugs, sortKey, sortDir])

  const handleQuickStatusChange = async (bugId: string, newStatus: BugStatus) => {
    const today = new Date().toISOString().slice(0, 10)
    let updated: ProjectBug | null = null
    setBugs((prev) =>
      prev.map((b) => {
        if (b.id !== bugId) return b
        updated = applyBugStatusTimestamps(b, newStatus, today)
        return updated
      })
    )
    if (updated) {
      setSyncState('saving')
      const res = await upsertBugToDb(updated)
      setSyncState(res.ok ? 'saved' : 'error')
      if (res.ok) setDbSource('supabase')
      if (res.missingLifecycleCols) setMissingLifecycleCols(true)
    }
  }

  const openAddModal = () => {
    setEditingBug(null)
    setFormState({
      title: '',
      category: categoryFilter !== 'ALL' ? categoryFilter : 'Bug',
      milestoneId: 'ms-3',
      module: 'Dashboard',
      severity: 'Medium',
      status: 'Open',
      reporter: '',
      pic: '',
      photoData: undefined,
      photosBefore: [],
      photosAfter: [],
      notes: '',
      createdAt: new Date().toISOString().slice(0, 10),
      inProgressAt: '',
      fixedAt: '',
      closedAt: '',
    })
    setPasteTarget('before')
    setModalOpen(true)
  }

  const openEditModal = (bug: ProjectBug) => {
    const beforeList = bug.photosBefore && bug.photosBefore.length > 0 ? bug.photosBefore : bug.photoData ? [bug.photoData] : []
    const afterList = bug.photosAfter || []
    setEditingBug(bug)
    setFormState({
      title: bug.title,
      category: bug.category || 'Bug',
      milestoneId: bug.milestoneId,
      module: bug.module,
      severity: bug.severity,
      status: bug.status,
      reporter: bug.reporter,
      pic: bug.pic,
      photoData: beforeList[0] || afterList[0],
      photosBefore: beforeList,
      photosAfter: afterList,
      notes: bug.notes,
      createdAt: bug.createdAt,
      inProgressAt: bug.inProgressAt || '',
      fixedAt: bug.fixedAt || '',
      closedAt: bug.closedAt || '',
    })
    setPasteTarget('before')
    setModalOpen(true)
  }

  const handlePhotosSelect = async (files: FileList | File[] | null | undefined, target: 'before' | 'after') => {
    if (!files || files.length === 0) return
    const key = target === 'before' ? 'photosBefore' : 'photosAfter'
    const currentCount = (formState[key] || []).length
    const remaining = Math.max(0, 5 - currentCount)
    if (remaining === 0) return

    setUploadingPhoto(target)
    try {
      const selected = Array.from(files).slice(0, remaining)
      const compressed: string[] = []
      for (const file of selected) {
        try {
          const url = await compressImageToDataUrl(file, 900, 0.7)
          compressed.push(url)
        } catch {
          // skip invalid image
        }
      }
      if (compressed.length > 0) {
        setFormState((prev) => {
          const nextList = [...(prev[key] || []), ...compressed].slice(0, 5)
          return {
            ...prev,
            [key]: nextList,
            photoData: target === 'before' ? nextList[0] : prev.photoData || nextList[0],
          }
        })
      }
    } finally {
      setUploadingPhoto(null)
    }
  }

  const handlePastePhoto = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items
    if (!items) return
    const pastedFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile()
        if (file) pastedFiles.push(file)
      }
    }
    if (pastedFiles.length > 0) {
      await handlePhotosSelect(pastedFiles, pasteTarget)
    }
  }

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formState.title.trim()) return
    const today = new Date().toISOString().slice(0, 10)

    let saved: ProjectBug
    if (editingBug) {
      const merged: ProjectBug = {
        ...editingBug,
        ...formState,
        reporter: formState.reporter.trim() || 'User',
        pic: formState.pic.trim() || 'Tim IT',
        inProgressAt: formState.inProgressAt || undefined,
        fixedAt: formState.fixedAt || undefined,
        closedAt: formState.closedAt || undefined,
        updatedAt: today,
      }
      saved =
        editingBug.status !== formState.status
          ? applyBugStatusTimestamps(merged, formState.status, today)
          : merged
      setBugs((prev) => prev.map((b) => (b.id === editingBug.id ? saved : b)))
    } else {
      const prefix =
        formState.category === 'Adjustment'
          ? 'ADJ'
          : formState.category === 'Enhancement'
          ? 'ENH'
          : 'BUG'
      const newId = `${prefix}-${String(bugs.length + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`
      const base: ProjectBug = {
        id: newId,
        ...formState,
        reporter: formState.reporter.trim() || 'User',
        pic: formState.pic.trim() || 'Tim IT',
        createdAt: formState.createdAt || today,
        inProgressAt: formState.inProgressAt || undefined,
        fixedAt: formState.fixedAt || undefined,
        closedAt: formState.closedAt || undefined,
        updatedAt: today,
      }
      saved = applyBugStatusTimestamps(base, formState.status, today)
      setBugs((prev) => [saved, ...prev])
    }

    setModalOpen(false)
    setSyncState('saving')
    const res = await upsertBugToDb(saved)
    setSyncState(res.ok ? 'saved' : 'error')
    if (res.ok) setDbSource('supabase')
    if (res.missingLifecycleCols) setMissingLifecycleCols(true)
  }

  const handleDeleteBug = async (bugId: string) => {
    setBugs((prev) => prev.filter((b) => b.id !== bugId))
    setModalOpen(false)
    setSyncState('saving')
    const res = await deleteBugFromDb(bugId)
    setSyncState(res.ok ? 'saved' : 'error')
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
          background: dbSource === 'supabase' ? '#e8f5e9' : '#fff3e0',
          color: dbSource === 'supabase' ? '#1b5e20' : '#e65100',
          border: `1px solid ${dbSource === 'supabase' ? '#a5d6a7' : '#ffcc80'}`,
        }}
      >
        <Database size={12} />
        {syncState === 'saving'
          ? 'Menyimpan...'
          : dbSource === 'supabase'
          ? syncState === 'saved'
            ? 'Tersimpan di DB'
            : 'Database Terhubung'
          : 'Mode Lokal'}
      </span>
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
          background: '#e53935',
          color: '#ffffff',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
          boxShadow: '0 2px 6px rgba(229, 57, 53, 0.25)',
        }}
      >
        <Plus size={14} />
        Tambah Item
      </button>
    </div>
  )

  return (
    <PageShell
      title="Adjustment & Bug Monitoring"
      subtitle="Tracking temuan bug, adjustment, & enhancement"
      icon={<Bug size={18} />}
      iconVariant="orange"
      topbarExtra={topbarExtra}
    >
      {needsTableSetup && (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fcd34d',
            borderRadius: 'var(--radius)',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '12px',
            color: '#92400e',
          }}
        >
          <span>
            <strong>Tabel <code>project_bugs</code> belum dibuat di Supabase.</strong> Jalankan{' '}
            <code>supabase/project_monitoring_tasks.sql</code> di Supabase SQL Editor.
          </span>
          <button
            type="button"
            onClick={fetchBugs}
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
            Sambungkan Ulang
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px' }}>
        <div className="container-panel-line" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px', boxShadow: 'var(--shadow)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Item</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text)', marginTop: '4px' }}>{stats.total}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600, marginTop: '2px' }}>
            {stats.bugCount} Bug · {stats.adjCount} Adjustment · {stats.enhCount} Enhancement
          </div>
        </div>
        <div className="container-panel-line" style={{ background: stats.open > 0 ? '#fff5f5' : 'var(--surface)', border: `1px solid ${stats.open > 0 ? '#fecaca' : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: '12px 16px', boxShadow: 'var(--shadow)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#b71c1c', textTransform: 'uppercase' }}>Open</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#b71c1c', marginTop: '4px' }}>{stats.open}</div>
        </div>
        <div className="container-panel-line" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px', boxShadow: 'var(--shadow)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#0d47a1', textTransform: 'uppercase' }}>In Progress</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#1565d8', marginTop: '4px' }}>{stats.inProgress}</div>
        </div>
        <div className="container-panel-line" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px', boxShadow: 'var(--shadow)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#1b5e20', textTransform: 'uppercase' }}>Fixed / Verified / Closed</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#2e7d32', marginTop: '4px' }}>{stats.fixedOrVerified}</div>
        </div>
      </div>

      {/* Filter & Table */}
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
        {/* Classification Quick Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            {(['ALL', ...CATEGORY_OPTIONS] as const).map((cat) => {
              const active = categoryFilter === cat
              const count =
                cat === 'ALL'
                  ? stats.total
                  : cat === 'Bug'
                  ? stats.bugCount
                  : cat === 'Adjustment'
                  ? stats.adjCount
                  : stats.enhCount
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '6px',
                    border: 'none',
                    background: active ? '#ffffff' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text-muted)',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  {cat === 'ALL' ? 'Semua Klasifikasi' : cat} ({count})
                </button>
              )
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setShowPriorityInfo((prev) => !prev)}
              title="Panduan Prioritas (Critical, High, Medium, Low)"
              aria-expanded={showPriorityInfo}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '8px',
                border: `1px solid ${showPriorityInfo ? '#90caf9' : 'var(--border)'}`,
                background: showPriorityInfo ? '#e3effd' : '#f8fafc',
                color: showPriorityInfo ? '#0d47a1' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Info size={14} />
              Panduan Prioritas
            </button>

            <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', border: '1px solid var(--border)' }}>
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
                Tabel ({filteredBugs.length})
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
                Gantt Timeline
              </button>
            </div>
          </div>
        </div>

        {showPriorityInfo && (
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '8px',
              fontSize: '11px',
            }}
          >
            <div style={{ background: '#ffffff', border: '1px solid #ef9a9a', borderRadius: '6px', padding: '7px 9px' }}>
              <div style={{ fontWeight: 800, color: '#b71c1c', marginBottom: '2px' }}>Critical</div>
              <div style={{ color: 'var(--text-muted)', lineHeight: 1.35 }}>Potensi stopper, mengganggu operasional utama.</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '6px', padding: '7px 9px' }}>
              <div style={{ fontWeight: 800, color: '#c62828', marginBottom: '2px' }}>High</div>
              <div style={{ color: 'var(--text-muted)', lineHeight: 1.35 }}>Fitur penting terganggu/tidak akurat, masih ada workaround.</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #ffe082', borderRadius: '6px', padding: '7px 9px' }}>
              <div style={{ fontWeight: 800, color: '#e65100', marginBottom: '2px' }}>Medium</div>
              <div style={{ color: 'var(--text-muted)', lineHeight: 1.35 }}>Fungsi utama normal, perlu penyesuaian (adjustment) UI/minor.</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '7px 9px' }}>
              <div style={{ fontWeight: 800, color: '#475569', marginBottom: '2px' }}>Low</div>
              <div style={{ color: 'var(--text-muted)', lineHeight: 1.35 }}>Kosmetik ringan atau enhancement di luar alur utama.</div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 240px', maxWidth: '340px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul, klasifikasi, reporter, PIC, atau modul..."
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

          <select className="filter-select" value={milestoneFilter} onChange={(e) => setMilestoneFilter(e.target.value)}>
            <option value="ALL">Semua Milestone</option>
            {INITIAL_MILESTONES.map((ms) => (
              <option key={ms.id} value={ms.id}>{ms.code}</option>
            ))}
          </select>

          <select className="filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select className="filter-select" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
            <option value="ALL">Semua Prioritas</option>
            {SEVERITY_OPTIONS.map((sv) => (
              <option key={sv} value={sv}>{sv}</option>
            ))}
          </select>
        </div>

        {missingLifecycleCols && (
          <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '8px 12px', fontSize: '11px', color: '#1e40af' }}>
            Info: Jalankan perintah <code>alter table public.project_bugs add column if not exists ...</code> dari{' '}
            <code>supabase/project_monitoring_tasks.sql</code> di Supabase SQL Editor agar tanggal mulai/selesai tersimpan permanen.
          </div>
        )}

        {viewMode === 'gantt' ? (
          <BugGanttChartView bugs={filteredBugs} onSelectBug={openEditModal} />
        ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid var(--border)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11px' }}>
                {(
                  [
                    { key: 'id', label: 'ID' },
                    { key: 'category', label: 'Klasifikasi' },
                    { key: 'title', label: 'Nama Item & Catatan' },
                    { key: 'photo', label: 'Foto' },
                    { key: 'reporter', label: 'Reporter' },
                    { key: 'pic', label: 'PIC' },
                    { key: 'createdAt', label: 'Riwayat Tanggal' },
                    { key: 'severity', label: 'Prioritas' },
                    { key: 'status', label: 'Status' },
                  ] as const
                ).map((col) => {
                  const isActive = sortKey === col.key
                  return (
                    <th
                      key={col.key}
                      onClick={() => handleToggleSort(col.key)}
                      style={{
                        padding: '9px 10px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                        color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                      }}
                      title={`Urutkan berdasarkan ${col.label}`}
                    >
                      {col.label}{' '}
                      <span style={{ fontSize: '10px', opacity: isActive ? 1 : 0.4 }}>
                        {isActive ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                      </span>
                    </th>
                  )
                })}
                <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {sortedBugs.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
                    Belum ada item yang sesuai filter.
                  </td>
                </tr>
              ) : (
                sortedBugs.map((bug) => {
                  const catStyle = getCategoryStyle(bug.category || 'Bug')
                  const stStyle = getBugStatusStyle(bug.status)
                  const svStyle = getSeverityStyle(bug.severity)
                  const ms = INITIAL_MILESTONES.find((m) => m.id === bug.milestoneId)
                  return (
                    <tr key={bug.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 800, color: 'var(--text)' }}>{bug.id}</div>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--primary)' }}>{ms?.code || bug.milestoneId}</div>
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '10px',
                            background: catStyle.bg,
                            color: catStyle.color,
                            border: `1px solid ${catStyle.border}`,
                          }}
                        >
                          {bug.category || 'Bug'}
                        </span>
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', maxWidth: '320px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '2px' }}>{bug.title}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                          <span style={{ fontWeight: 700, color: '#475569' }}>[{bug.module}]</span> {bug.notes}
                        </div>
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top' }}>
                        {(() => {
                          const beforeList = bug.photosBefore && bug.photosBefore.length > 0 ? bug.photosBefore : bug.photoData ? [bug.photoData] : []
                          const afterList = bug.photosAfter || []
                          if (beforeList.length === 0 && afterList.length === 0) {
                            return (
                              <span style={{ fontSize: '11px', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <ImageIcon size={12} /> —
                              </span>
                            )
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setLightboxData({ title: `${bug.id} · ${bug.title}`, before: beforeList, after: afterList })}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px',
                                border: '1px solid var(--border)',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                background: '#f8fafc',
                              }}
                              title={`Before: ${beforeList.length} foto · After: ${afterList.length} foto (klik untuk lihat)`}
                            >
                              {beforeList[0] && (
                                <img src={beforeList[0]} alt="Before" style={{ width: '40px', height: '32px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #ef9a9a' }} />
                              )}
                              {afterList[0] && (
                                <img src={afterList[0]} alt="After" style={{ width: '40px', height: '32px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #86efac' }} />
                              )}
                              <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-muted)', padding: '0 4px', whiteSpace: 'nowrap' }}>
                                {beforeList.length > 0 && `B:${beforeList.length}`}
                                {beforeList.length > 0 && afterList.length > 0 && ' · '}
                                {afterList.length > 0 && `A:${afterList.length}`}
                              </span>
                            </button>
                          )
                        })()}
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap', fontWeight: 700, color: 'var(--text)' }}>
                        {bug.reporter}
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {bug.pic}
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', whiteSpace: 'nowrap', fontSize: '10px', lineHeight: 1.45 }}>
                        <div style={{ color: 'var(--text)', fontWeight: 700 }}>Lapor: {bug.createdAt}</div>
                        {bug.inProgressAt && <div style={{ color: '#1565d8' }}>Kerja: {bug.inProgressAt}</div>}
                        {bug.fixedAt && <div style={{ color: '#e65100' }}>Fix: {bug.fixedAt}</div>}
                        {bug.closedAt && <div style={{ color: '#2e7d32', fontWeight: 700 }}>Tutup: {bug.closedAt}</div>}
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top' }}>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '10px',
                            background: svStyle.bg,
                            color: svStyle.color,
                            border: `1px solid ${svStyle.border}`,
                          }}
                        >
                          {bug.severity}
                        </span>
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top' }}>
                        <select
                          value={bug.status}
                          onChange={(e) => handleQuickStatusChange(bug.id, e.target.value as BugStatus)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '12px',
                            border: `1px solid ${stStyle.border}`,
                            background: stStyle.bg,
                            color: stStyle.color,
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>

                      <td style={{ padding: '10px', verticalAlign: 'top', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => openEditModal(bug)}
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
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          onPaste={handlePastePhoto}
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
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--border)', background: '#f8fafc' }}>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>
                {editingBug ? `Edit Item (${editingBug.id})` : 'Tambah Adjustment / Bug / Enhancement'}
              </div>
              <button type="button" onClick={() => setModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveModal} style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Klasifikasi *
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value as IssueCategory })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px', fontWeight: 700 }}
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Judul / Nama Item *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                    placeholder="Contoh: Sesuaikan layout kartu KPI"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Reporter *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.reporter}
                    onChange={(e) => setFormState({ ...formState, reporter: e.target.value })}
                    placeholder="Nama pelapor"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    PIC / Assignee
                  </label>
                  <input
                    type="text"
                    value={formState.pic}
                    onChange={(e) => setFormState({ ...formState, pic: e.target.value })}
                    placeholder="Developer yang menangani"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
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
                      <option key={ms.id} value={ms.id}>{ms.code}: {ms.title}</option>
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
                    placeholder="Overview Patroli / Laporan / dll"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Prioritas / Severity
                  </label>
                  <select
                    value={formState.severity}
                    onChange={(e) => setFormState({ ...formState, severity: e.target.value as BugSeverity })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  >
                    {SEVERITY_OPTIONS.map((sv) => (
                      <option key={sv} value={sv}>{sv}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Status
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value as BugStatus })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Lifecycle Timestamps */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '3px' }}>
                    Dilaporkan
                  </label>
                  <input
                    type="date"
                    value={formState.createdAt}
                    onChange={(e) => setFormState({ ...formState, createdAt: e.target.value })}
                    style={{ width: '100%', padding: '6px 7px', borderRadius: '7px', border: '1px solid var(--border)', fontSize: '11px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '3px' }}>
                    Mulai Kerja
                  </label>
                  <input
                    type="date"
                    value={formState.inProgressAt || ''}
                    onChange={(e) => setFormState({ ...formState, inProgressAt: e.target.value })}
                    style={{ width: '100%', padding: '6px 7px', borderRadius: '7px', border: '1px solid var(--border)', fontSize: '11px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '3px' }}>
                    Selesai (Fix)
                  </label>
                  <input
                    type="date"
                    value={formState.fixedAt || ''}
                    onChange={(e) => setFormState({ ...formState, fixedAt: e.target.value })}
                    style={{ width: '100%', padding: '6px 7px', borderRadius: '7px', border: '1px solid var(--border)', fontSize: '11px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '3px' }}>
                    Ditutup
                  </label>
                  <input
                    type="date"
                    value={formState.closedAt || ''}
                    onChange={(e) => setFormState({ ...formState, closedAt: e.target.value })}
                    style={{ width: '100%', padding: '6px 7px', borderRadius: '7px', border: '1px solid var(--border)', fontSize: '11px' }}
                  />
                </div>
              </div>

              {/* Photo Upload / Paste — Before & After (max 5 each) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {(['before', 'after'] as const).map((section) => {
                  const list = (section === 'before' ? formState.photosBefore : formState.photosAfter) || []
                  const isBefore = section === 'before'
                  const isPasteActive = pasteTarget === section
                  return (
                    <div
                      key={section}
                      onClick={() => setPasteTarget(section)}
                      style={{
                        border: `1.5px dashed ${isPasteActive ? (isBefore ? '#ef4444' : '#22c55e') : '#cbd5e1'}`,
                        borderRadius: '8px',
                        padding: '10px',
                        background: isBefore ? '#fffafa' : '#f0fdf4',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: isBefore ? '#b71c1c' : '#166534' }}>
                          {isBefore ? 'Foto Before / Error' : 'Foto After / Hasil Fix'}
                        </span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>
                          {list.length}/5
                        </span>
                      </div>

                      {list.length < 5 && (
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '5px 10px',
                            borderRadius: '7px',
                            background: '#ffffff',
                            border: '1px solid var(--border)',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            color: 'var(--text)',
                            width: 'fit-content',
                          }}
                        >
                          <Upload size={12} />
                          {uploadingPhoto === section ? 'Memproses...' : 'Pilih Foto / Paste Ctrl+V'}
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            style={{ display: 'none' }}
                            onChange={(e) => handlePhotosSelect(e.target.files, section)}
                          />
                        </label>
                      )}

                      {list.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {list.map((src, idx) => (
                            <div key={idx} style={{ position: 'relative' }}>
                              <img
                                src={src}
                                alt={`${section}-${idx + 1}`}
                                onClick={(ev) => {
                                  ev.stopPropagation()
                                  setLightboxData({
                                    title: formState.title || (editingBug ? editingBug.id : 'Preview Foto'),
                                    before: formState.photosBefore || [],
                                    after: formState.photosAfter || [],
                                  })
                                }}
                                title="Klik untuk perbesar foto"
                                style={{ width: '58px', height: '46px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border)', cursor: 'zoom-in' }}
                              />
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation()
                                  const key = isBefore ? 'photosBefore' : 'photosAfter'
                                  setFormState((prev) => {
                                    const next = (prev[key] || []).filter((_, i) => i !== idx)
                                    return {
                                      ...prev,
                                      [key]: next,
                                      photoData: isBefore ? next[0] || (prev.photosAfter || [])[0] : prev.photoData,
                                    }
                                  })
                                }}
                                style={{
                                  position: 'absolute',
                                  top: '-5px',
                                  right: '-5px',
                                  background: 'rgba(15, 23, 42, 0.85)',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '50%',
                                  width: '18px',
                                  height: '18px',
                                  display: 'grid',
                                  placeItems: 'center',
                                  cursor: 'pointer',
                                }}
                                title="Hapus foto"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Catatan / Detail
                </label>
                <textarea
                  rows={3}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder="Jelaskan detail bug, adjustment yang diminta, atau enhancement..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                {editingBug ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteBug(editingBug.id)}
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
                    style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: 'var(--text)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', background: '#e53935', color: '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Lightbox Gallery (Before & After) */}
      {lightboxData && (
        <div
          onClick={() => setLightboxData(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.85)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '24px',
            overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              padding: '18px 20px',
              maxWidth: '960px',
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>{lightboxData.title}</div>
              <button
                type="button"
                onClick={() => setLightboxData(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            {lightboxData.before.length > 0 && (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#b71c1c', marginBottom: '8px' }}>
                  Before / Error ({lightboxData.before.length})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  {lightboxData.before.map((src, i) => (
                    <img key={i} src={src} alt={`Before ${i + 1}`} style={{ width: '100%', maxHeight: '360px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #fecaca', background: '#f8fafc' }} />
                  ))}
                </div>
              </div>
            )}

            {lightboxData.after.length > 0 && (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#166534', marginBottom: '8px' }}>
                  After / Hasil Perbaikan ({lightboxData.after.length})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  {lightboxData.after.map((src, i) => (
                    <img key={i} src={src} alt={`After ${i + 1}`} style={{ width: '100%', maxHeight: '360px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #bbf7d0', background: '#f8fafc' }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </PageShell>
  )
}
