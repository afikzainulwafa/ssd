import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export type IssueCategory = 'Bug' | 'Adjustment' | 'Enhancement'
export type BugStatus = 'Open' | 'In Progress' | 'Fixed' | 'Verified' | 'Closed'
export type BugSeverity = 'Critical' | 'High' | 'Medium' | 'Low'

export interface ProjectBug {
  id: string
  title: string
  category: IssueCategory
  milestoneId: string
  module: string
  severity: BugSeverity
  status: BugStatus
  reporter: string
  pic: string
  photoData?: string
  notes: string
  createdAt: string
  updatedAt: string
}

export const INITIAL_BUGS: ProjectBug[] = [
  {
    id: 'BUG-001',
    title: 'Polyline rute patroli terputus saat GPS loncat koordinat',
    category: 'Bug',
    milestoneId: 'ms-3',
    module: 'Overview Patroli',
    severity: 'High',
    status: 'In Progress',
    reporter: 'Afik Zainul',
    pic: 'Eko Wijaya',
    notes: 'Perlu filter gap > 800m agar garis tidak menarik garis lurus menyeberangi blok.',
    createdAt: '2026-08-08',
    updatedAt: '2026-08-10',
  },
  {
    id: 'ADJ-002',
    title: 'Sesuaikan lebar kolom & warna kartu statistik Total/Avg/Min/Max',
    category: 'Adjustment',
    milestoneId: 'ms-3',
    module: 'Utilisasi Kendaraan & GPS',
    severity: 'Medium',
    status: 'Open',
    reporter: 'Tim Bisnis',
    pic: 'Citra Dewi',
    notes: 'Ikuti styling accent-bordered cards seperti pada mockup terbaru.',
    createdAt: '2026-08-11',
    updatedAt: '2026-08-11',
  },
  {
    id: 'ENH-003',
    title: 'Tambahkan filter rentang tanggal kustom pada Export CSV',
    category: 'Enhancement',
    milestoneId: 'ms-3',
    module: 'Analisis Patroli',
    severity: 'Low',
    status: 'Open',
    reporter: 'Tim Operasional',
    pic: 'Dian Kusuma',
    notes: 'Permintaan tambahan agar nama file CSV menyertakan periode tanggal aktif.',
    createdAt: '2026-08-12',
    updatedAt: '2026-08-12',
  },
]

const TABLE = 'project_bugs'

interface DbBugRow {
  id: string
  title: string
  category?: string | null
  milestone_id: string
  module: string
  severity: string
  status: string
  reporter: string
  pic: string
  photo_data: string | null
  notes: string
  created_at: string
  updated_at: string
}

function rowToBug(row: DbBugRow): ProjectBug {
  const cat = row.category
  const validCategory: IssueCategory =
    cat === 'Adjustment' || cat === 'Enhancement' ? cat : 'Bug'
  return {
    id: row.id,
    title: row.title,
    category: validCategory,
    milestoneId: row.milestone_id,
    module: row.module,
    severity: row.severity as BugSeverity,
    status: row.status as BugStatus,
    reporter: row.reporter,
    pic: row.pic,
    photoData: row.photo_data || undefined,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function bugToRow(bug: ProjectBug): DbBugRow {
  return {
    id: bug.id,
    title: bug.title,
    category: bug.category || 'Bug',
    milestone_id: bug.milestoneId,
    module: bug.module,
    severity: bug.severity,
    status: bug.status,
    reporter: bug.reporter,
    pic: bug.pic,
    photo_data: bug.photoData || null,
    notes: bug.notes,
    created_at: bug.createdAt,
    updated_at: bug.updatedAt,
  }
}

export interface LoadBugsResult {
  bugs: ProjectBug[]
  source: 'supabase' | 'local'
  needsTableSetup: boolean
  errorMessage?: string
}

export async function loadBugsFromDb(): Promise<LoadBugsResult> {
  if (!isSupabaseConfigured) {
    return {
      bugs: INITIAL_BUGS,
      source: 'local',
      needsTableSetup: false,
      errorMessage: 'Supabase belum dikonfigurasi di .env.local',
    }
  }

  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    const isMissingTable =
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.toLowerCase().includes('does not exist') ||
      error.message?.toLowerCase().includes('could not find the table')

    return {
      bugs: INITIAL_BUGS,
      source: 'local',
      needsTableSetup: isMissingTable,
      errorMessage: error.message,
    }
  }

  if (!data || data.length === 0) {
    const { error: seedError } = await supabase
      .from(TABLE)
      .upsert(INITIAL_BUGS.map(bugToRow), { onConflict: 'id' })
    if (seedError) {
      return {
        bugs: INITIAL_BUGS,
        source: 'local',
        needsTableSetup: false,
        errorMessage: seedError.message,
      }
    }
    return { bugs: INITIAL_BUGS, source: 'supabase', needsTableSetup: false }
  }

  return {
    bugs: (data as DbBugRow[]).map(rowToBug),
    source: 'supabase',
    needsTableSetup: false,
  }
}

export async function upsertBugToDb(bug: ProjectBug): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' }
  const { error } = await supabase.from(TABLE).upsert(bugToRow(bug), { onConflict: 'id' })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function deleteBugFromDb(bugId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' }
  const { error } = await supabase.from(TABLE).delete().eq('id', bugId)
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function compressImageToDataUrl(file: File, maxWidth = 1000, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format gambar tidak valid'))
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1
        const width = Math.round(img.width * scale)
        const height = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
