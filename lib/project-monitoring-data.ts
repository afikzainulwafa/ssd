export type TaskStatus = 'Done' | 'In Progress' | 'In Review' | 'Blocked' | 'To Do'
export type TeamRole = 'Frontend' | 'Backend' | 'Fullstack' | 'QA / UAT' | 'DevOps / Infra'
export type MilestoneStatus = 'Completed' | 'In Progress' | 'At Risk' | 'Planned'

export interface MilestoneDef {
  id: string
  code: string
  title: string
  description: string
  startDate: string
  targetDate: string
  lead: string
  status: MilestoneStatus
}

export interface ProjectTask {
  id: string
  milestoneId: string
  title: string
  module: string
  team: TeamRole
  pic: string
  status: TaskStatus
  progress: number
  startDate: string
  targetDate: string
  mockupPath?: string
  notes: string
  updatedAt: string
}

export const INITIAL_MILESTONES: MilestoneDef[] = [
  {
    id: 'ms-1',
    code: 'Milestone 1',
    title: 'Fondasi, Master Data & Ingesti GPS',
    description: 'Setup arsitektur production, autentikasi & RBAC, master data kendaraan/IMEI, rute bank, jadwal patroli, dan pipeline fetch GPS harian.',
    startDate: '2026-06-01',
    targetDate: '2026-06-30',
    lead: 'Backend & Infra Lead',
    status: 'Completed',
  },
  {
    id: 'ms-2',
    code: 'Milestone 2',
    title: 'Engine Analisis & Alur Laporan Patroli',
    description: 'Algoritma deteksi anomali (berhenti >30m, keluar rute, kecepatan >50 km/jam), klasifikasi laporan harian, serta modul Tinjau & Hasil Laporan.',
    startDate: '2026-07-01',
    targetDate: '2026-07-31',
    lead: 'Fullstack & Data Lead',
    status: 'In Progress',
  },
  {
    id: 'ms-3',
    code: 'Milestone 3',
    title: 'Dashboard Analitik, Peta & Konfigurasi',
    description: 'Implementasi dashboard Analisis Patroli, Overview Patroli (Peta ArcGIS & Playback), Utilisasi Kendaraan & GPS, dan Parameter Super Admin.',
    startDate: '2026-08-01',
    targetDate: '2026-08-31',
    lead: 'Frontend Lead',
    status: 'In Progress',
  },
  {
    id: 'ms-4',
    code: 'Milestone 4',
    title: 'Hardening Production, UAT & Go-Live',
    description: 'Integrasi penuh server GPS live, load & security testing, UAT bersama tim operasional estate, training PIC, dan rilis production.',
    startDate: '2026-09-01',
    targetDate: '2026-09-20',
    lead: 'QA & DevOps Lead',
    status: 'Planned',
  },
]

export const INITIAL_TASKS: ProjectTask[] = [
  // Milestone 1
  {
    id: 'ST-101',
    milestoneId: 'ms-1',
    title: 'Setup Database Schema & Migrasi Production',
    module: 'Core Infrastructure',
    team: 'Backend',
    pic: 'Andi Pratama',
    status: 'Done',
    progress: 100,
    startDate: '2026-06-01',
    targetDate: '2026-06-10',
    notes: 'Skema tabel kendaraan, IMEI, rute, jadwal, dan log GPS sudah terdeploy di staging.',
    updatedAt: '2026-06-10',
  },
  {
    id: 'ST-102',
    milestoneId: 'ms-1',
    title: 'Autentikasi SSO & Hak Akses Role (Admin, PIC, Manajer, Super Admin)',
    module: 'Auth & RBAC',
    team: 'Backend',
    pic: 'Budi Santoso',
    status: 'Done',
    progress: 100,
    startDate: '2026-06-08',
    targetDate: '2026-06-18',
    notes: 'Scope filter Region/Area/Estate terikat otomatis ke akun user.',
    updatedAt: '2026-06-17',
  },
  {
    id: 'ST-103',
    milestoneId: 'ms-1',
    title: 'Master Data Kendaraan, Perangkat GPS (IMEI) & Rute Bank',
    module: 'Input Data',
    team: 'Fullstack',
    pic: 'Citra Dewi',
    status: 'Done',
    progress: 100,
    startDate: '2026-06-12',
    targetDate: '2026-06-25',
    notes: 'CRUD master kendaraan, pairing IMEI, dan import poligon/jalur rute bank selesai.',
    updatedAt: '2026-06-24',
  },
  {
    id: 'ST-104',
    milestoneId: 'ms-1',
    title: 'Scheduler Cron Fetch GPS Harian (Window 07:00–07:00, Fetch 08:00)',
    module: 'GPS Ingestion',
    team: 'Backend',
    pic: 'Andi Pratama',
    status: 'Done',
    progress: 100,
    startDate: '2026-06-20',
    targetDate: '2026-06-30',
    notes: 'Job cron berjalan stabil di staging dengan retry mechanism jika server GPS timeout.',
    updatedAt: '2026-06-29',
  },

  // Milestone 2
  {
    id: 'ST-201',
    milestoneId: 'ms-2',
    title: 'Engine Klasifikasi Laporan (Unit Rusak, GPS Rusak, Normal, Urgent)',
    module: 'Analysis Engine',
    team: 'Backend',
    pic: 'Andi Pratama',
    status: 'Done',
    progress: 100,
    startDate: '2026-07-01',
    targetDate: '2026-07-10',
    notes: 'Preseden klasifikasi (Unit Rusak > GPS Rusak > Normal/Urgent) sudah lolos unit test.',
    updatedAt: '2026-07-10',
  },
  {
    id: 'ST-202',
    milestoneId: 'ms-2',
    title: 'Deteksi Anomali GPS (Berhenti >30m, Keluar Rute, Kecepatan >50 km/jam)',
    module: 'Analysis Engine',
    team: 'Backend',
    pic: 'Budi Santoso',
    status: 'In Review',
    progress: 90,
    startDate: '2026-07-06',
    targetDate: '2026-07-18',
    notes: 'Sedang validasi akurasi geofence buffer keluar rute menggunakan sampel data LPYE.',
    updatedAt: '2026-07-16',
  },
  {
    id: 'ST-203',
    milestoneId: 'ms-2',
    title: 'Halaman Tinjau Laporan Patroli (PIC Review & Komentar Anomali)',
    module: 'Laporan',
    team: 'Frontend',
    pic: 'Dian Kusuma',
    status: 'In Progress',
    progress: 75,
    startDate: '2026-07-12',
    targetDate: '2026-07-25',
    mockupPath: '/review-patrol',
    notes: 'Integrasi API list laporan & modal detail kejadian berjalan; sisa validasi form submit PIC.',
    updatedAt: '2026-07-19',
  },
  {
    id: 'ST-204',
    milestoneId: 'ms-2',
    title: 'Halaman Hasil Laporan Patroli & Approval Manajer',
    module: 'Laporan',
    team: 'Frontend',
    pic: 'Citra Dewi',
    status: 'In Progress',
    progress: 60,
    startDate: '2026-07-18',
    targetDate: '2026-07-31',
    mockupPath: '/hasil-laporan-patroli',
    notes: 'Menunggu endpoint final approval status & export PDF/Excel dari tim Backend.',
    updatedAt: '2026-07-19',
  },

  // Milestone 3
  {
    id: 'ST-301',
    milestoneId: 'ms-3',
    title: 'Dashboard Analisis Patroli (KPI, Donut Chart, Drilldown & Date Picker)',
    module: 'Dashboard',
    team: 'Frontend',
    pic: 'Dian Kusuma',
    status: 'In Progress',
    progress: 70,
    startDate: '2026-08-01',
    targetDate: '2026-08-12',
    mockupPath: '/reports',
    notes: 'Layout Single Horizontal Summary & filter prioritas Normal/Urgent sudah sesuai mockup.',
    updatedAt: '2026-08-05',
  },
  {
    id: 'ST-302',
    milestoneId: 'ms-3',
    title: 'Overview Patroli (Peta ArcGIS, Playback Rute & Coverage Blok)',
    module: 'Dashboard',
    team: 'Fullstack',
    pic: 'Eko Wijaya',
    status: 'Blocked',
    progress: 40,
    startDate: '2026-08-05',
    targetDate: '2026-08-20',
    mockupPath: '/overview-patrol',
    notes: 'Blocker: Menunggu kredensial/token ArcGIS Enterprise & optimasi payload GeoJSON blok.',
    updatedAt: '2026-08-08',
  },
  {
    id: 'ST-303',
    milestoneId: 'ms-3',
    title: 'Utilisasi Kendaraan & GPS (Shift 1–3, Daily Rows & Summary Stats)',
    module: 'Dashboard',
    team: 'Frontend',
    pic: 'Citra Dewi',
    status: 'In Review',
    progress: 85,
    startDate: '2026-08-10',
    targetDate: '2026-08-24',
    mockupPath: '/utilization',
    notes: 'UI sudah selesai dan sinkron dengan backend staging; menunggu review bisnis.',
    updatedAt: '2026-08-10',
  },
  {
    id: 'ST-304',
    milestoneId: 'ms-3',
    title: 'Super Admin — Ambang Batas & Parameter Sistem + Audit Log',
    module: 'Super Admin',
    team: 'Fullstack',
    pic: 'Budi Santoso',
    status: 'To Do',
    progress: 15,
    startDate: '2026-08-18',
    targetDate: '2026-08-31',
    mockupPath: '/super-admin/thresholds',
    notes: 'Desain mockup & daftar parameter sudah final, implementasi backend dimulai minggu depan.',
    updatedAt: '2026-08-01',
  },

  // Milestone 4
  {
    id: 'ST-401',
    milestoneId: 'ms-4',
    title: 'Integrasi Live Server GPS Production & Load Testing (6 Bulan Data)',
    module: 'DevOps & QA',
    team: 'DevOps / Infra',
    pic: 'Fajar Nugroho',
    status: 'To Do',
    progress: 0,
    startDate: '2026-09-01',
    targetDate: '2026-09-07',
    notes: 'Simulasi beban query agregasi 6 bulan untuk seluruh region & estate.',
    updatedAt: '2026-08-01',
  },
  {
    id: 'ST-402',
    milestoneId: 'ms-4',
    title: 'UAT (User Acceptance Test) Operasional Keamanan & Manajemen Estate',
    module: 'QA / UAT',
    team: 'QA / UAT',
    pic: 'Gita Permata',
    status: 'To Do',
    progress: 0,
    startDate: '2026-09-06',
    targetDate: '2026-09-14',
    notes: 'Skenario UAT disiapkan mengacu pada Dokumen Spesifikasi v0.3 & planning.md.',
    updatedAt: '2026-08-01',
  },
  {
    id: 'ST-403',
    milestoneId: 'ms-4',
    title: 'Deployment Production, Rollout & Training PIC Estate',
    module: 'Go-Live',
    team: 'DevOps / Infra',
    pic: 'Fajar Nugroho',
    status: 'To Do',
    progress: 0,
    startDate: '2026-09-14',
    targetDate: '2026-09-20',
    notes: 'Cutover production & pendampingan hari pertama operasional.',
    updatedAt: '2026-08-01',
  },
]
