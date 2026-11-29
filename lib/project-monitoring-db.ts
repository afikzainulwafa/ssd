import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { INITIAL_TASKS, ProjectTask, TaskStatus, TeamRole } from '@/lib/project-monitoring-data'

const TABLE = 'project_monitoring_tasks'

interface DbTaskRow {
  id: string
  milestone_id: string
  title: string
  module: string
  team: string
  pic: string
  status: string
  progress: number
  start_date?: string | null
  target_date: string
  mockup_path: string | null
  notes: string
  updated_at: string
}

function rowToTask(row: DbTaskRow): ProjectTask {
  return {
    id: row.id,
    milestoneId: row.milestone_id,
    title: row.title,
    module: row.module,
    team: row.team as TeamRole,
    pic: row.pic,
    status: row.status as TaskStatus,
    progress: Number(row.progress) || 0,
    startDate: row.start_date || row.target_date,
    targetDate: row.target_date,
    mockupPath: row.mockup_path || undefined,
    notes: row.notes || '',
    updatedAt: row.updated_at,
  }
}

function taskToRow(task: ProjectTask): DbTaskRow {
  return {
    id: task.id,
    milestone_id: task.milestoneId,
    title: task.title,
    module: task.module,
    team: task.team,
    pic: task.pic,
    status: task.status,
    progress: task.progress,
    start_date: task.startDate || task.targetDate,
    target_date: task.targetDate,
    mockup_path: task.mockupPath || null,
    notes: task.notes,
    updated_at: task.updatedAt,
  }
}

export interface LoadTasksResult {
  tasks: ProjectTask[]
  source: 'supabase' | 'local'
  needsTableSetup: boolean
  errorMessage?: string
}

export async function loadProjectTasksFromDb(): Promise<LoadTasksResult> {
  if (!isSupabaseConfigured) {
    return {
      tasks: INITIAL_TASKS,
      source: 'local',
      needsTableSetup: false,
      errorMessage: 'Supabase belum dikonfigurasi di .env.local',
    }
  }

  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .order('id', { ascending: true })

  if (error) {
    const isMissingTable =
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.toLowerCase().includes('does not exist') ||
      error.message?.toLowerCase().includes('could not find the table')

    return {
      tasks: INITIAL_TASKS,
      source: 'local',
      needsTableSetup: isMissingTable,
      errorMessage: error.message,
    }
  }

  if (!data || data.length === 0) {
    const seedRows = INITIAL_TASKS.map(taskToRow)
    const { error: seedError } = await supabase.from(TABLE).upsert(seedRows, { onConflict: 'id' })
    if (seedError) {
      return {
        tasks: INITIAL_TASKS,
        source: 'local',
        needsTableSetup: false,
        errorMessage: seedError.message,
      }
    }
    return {
      tasks: INITIAL_TASKS,
      source: 'supabase',
      needsTableSetup: false,
    }
  }

  return {
    tasks: (data as DbTaskRow[]).map(rowToTask),
    source: 'supabase',
    needsTableSetup: false,
  }
}

export async function upsertProjectTaskToDb(task: ProjectTask): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' }
  const { error } = await supabase.from(TABLE).upsert(taskToRow(task), { onConflict: 'id' })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function deleteProjectTaskFromDb(taskId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' }
  const { error } = await supabase.from(TABLE).delete().eq('id', taskId)
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function resetProjectTasksInDb(): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' }
  const { error: delError } = await supabase.from(TABLE).delete().neq('id', '')
  if (delError) return { ok: false, error: delError.message }
  const { error: insError } = await supabase.from(TABLE).upsert(INITIAL_TASKS.map(taskToRow), { onConflict: 'id' })
  if (insError) return { ok: false, error: insError.message }
  return { ok: true }
}
