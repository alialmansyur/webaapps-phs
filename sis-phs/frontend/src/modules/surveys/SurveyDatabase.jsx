import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileText,
  Filter,
  History,
  Plus,
  RefreshCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'
import { ImportSurveyModal } from './ImportSurveyModal'
import { ExportOfficialPhsButton } from '../reports/ExportOfficialPhsButton'
import { StatCard } from '../../components/ui/StatCard'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import {
  fetchSurveyDatabaseOptions,
  fetchSurveyRecordDetail,
  fetchSurveyRecords,
  validateSurveyDinkes,
  validateSurveyPuskesmas,
  voidSurveyRecord,
} from '../../services/api/interventionsApi'
import { getCurrentRole } from '../../services/auth'

const defaultFilters = {
  periodId: '',
  puskesmasId: '',
  healthStatus: '',
  status: '',
  puskesmasValidationStatus: '',
  dinkesValidationStatus: '',
}

const VALIDATION_FILTER_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'VALID', label: 'Valid' },
  { value: 'INVALID', label: 'Tidak Valid' },
  { value: 'PENDING', label: 'Belum Divalidasi' },
]

function getValidationBadgeMeta(status) {
  const code = String(status || 'PENDING').toUpperCase()
  if (code === 'VALID') {
    return {
      label: 'Valid',
      className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
    }
  }
  if (code === 'INVALID') {
    return {
      label: 'Tidak Valid',
      className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300',
    }
  }
  return {
    label: 'Belum Divalidasi',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  }
}

function formatDate(value) {
  if (!value) return '-'
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return value
  }
}

export default function SurveyDatabase() {
  const role = getCurrentRole()
  const navigate = useNavigate()
  const { isLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)

  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)

  const [records, setRecords] = useState([])
  const [stats, setStats] = useState({
    total_surveys: 0,
    healthy_count: 0,
    unhealthy_count: 0,
    void_count: 0,
  })
  const [meta, setMeta] = useState({
    page: 1,
    perPage: 10,
    total: 0,
    totalPages: 1,
  })
  const [options, setOptions] = useState({
    periods: [],
    puskesmas: [],
    statuses: [],
    healthStatuses: [],
  })

  // Detail Modal State
  const [selectedSurveyId, setSelectedSurveyId] = useState(null)
  const [detailData, setDetailData] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Void Modal State
  const [voidingSurvey, setVoidingSurvey] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidSubmitting, setVoidSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState(null)

  // Validation Modal State (Puskesmas / Kab-Kota)
  const [validatingTarget, setValidatingTarget] = useState(null) // { survey, level: 'puskesmas' | 'dinkes' }
  const [validationDecision, setValidationDecision] = useState('VALID')
  const [validationNote, setValidationNote] = useState('')
  const [validationSubmitting, setValidationSubmitting] = useState(false)

  // Load Filter Options
  useEffect(() => {
    let alive = true
    fetchSurveyDatabaseOptions()
      .then((res) => {
        if (!alive) return
        setOptions({
          periods: res.periods || [],
          puskesmas: res.puskesmas || [],
          statuses: res.statuses || [
            { value: 'SUBMITTED', label: 'Terkirim (Submitted)' },
            { value: 'VOID', label: 'Dibatalkan (VOID)' },
          ],
          healthStatuses: res.health_statuses || [
            { value: 'SEHAT', label: 'Sehat (IKS 1.0)' },
            { value: 'TIDAK_SEHAT', label: 'Tidak Sehat (IKS < 1.0)' },
          ],
        })
      })
      .catch((err) => console.error('Failed loading database options', err))

    return () => {
      alive = false
    }
  }, [])

  // Load Records
  const loadRecords = async () => {
    try {
      const res = await fetchSurveyRecords({
        page,
        perPage: 10,
        search,
        periodId: filters.periodId,
        puskesmasId: filters.puskesmasId,
        healthStatus: filters.healthStatus,
        status: filters.status,
        puskesmasValidationStatus: filters.puskesmasValidationStatus,
        dinkesValidationStatus: filters.dinkesValidationStatus,
      })

      setRecords(res.data || [])
      setStats(res.stats || {
        total_surveys: 0,
        healthy_count: 0,
        unhealthy_count: 0,
        void_count: 0,
      })
      setMeta(res.meta || {
        page: 1,
        perPage: 10,
        total: (res.data || []).length,
        totalPages: 1,
      })
    } catch (err) {
      console.error('Failed fetching survey records', err)
    }
  }

  useEffect(() => {
    loadRecords()
  }, [
    page,
    search,
    filters.periodId,
    filters.puskesmasId,
    filters.healthStatus,
    filters.status,
    filters.puskesmasValidationStatus,
    filters.dinkesValidationStatus,
  ])

  const openValidationModal = (survey, level) => {
    const currentStatus =
      level === 'puskesmas'
        ? survey.puskesmas_validation_status || 'PENDING'
        : survey.dinkes_validation_status || 'PENDING'
    const currentNote =
      level === 'puskesmas'
        ? survey.puskesmas_validation_note || ''
        : survey.dinkes_validation_note || ''

    setValidatingTarget({ survey, level })
    setValidationDecision(currentStatus === 'PENDING' ? 'VALID' : currentStatus)
    setValidationNote(currentNote)
  }

  const handleValidationSubmit = async (e) => {
    e.preventDefault()
    if (!validatingTarget) return

    setValidationSubmitting(true)
    try {
      const { survey, level } = validatingTarget
      if (level === 'puskesmas') {
        await validateSurveyPuskesmas(survey.id, validationDecision, validationNote.trim())
      } else {
        await validateSurveyDinkes(survey.id, validationDecision, validationNote.trim())
      }

      setValidatingTarget(null)
      setValidationNote('')
      setFeedbackMsg({
        type: 'success',
        text: `Validasi ${level === 'puskesmas' ? 'Puskesmas' : 'Kabupaten/Kota'} berhasil disimpan.`,
      })
      loadRecords()
      if (selectedSurveyId === survey.id) {
        handleOpenDetail(survey.id)
      }
    } catch (err) {
      alert(err.message || 'Gagal menyimpan status validasi.')
    } finally {
      setValidationSubmitting(false)
    }
  }

  // Open Detail
  const handleOpenDetail = async (surveyId) => {
    setSelectedSurveyId(surveyId)
    setDetailLoading(true)
    setDetailData(null)
    try {
      const res = await fetchSurveyRecordDetail(surveyId)
      setDetailData(res.data)
    } catch (err) {
      console.error('Failed fetching detail', err)
      setFeedbackMsg({ type: 'error', text: 'Gagal memuat detail survei' })
    } finally {
      setDetailLoading(false)
    }
  }

  // Handle VOID submit
  const handleVoidSubmit = async (e) => {
    e.preventDefault()
    if (!voidReason || voidReason.trim().length < 5) {
      alert('Alasan pembatalan minimal 5 karakter.')
      return
    }

    setVoidSubmitting(true)
    try {
      await voidSurveyRecord(voidingSurvey.id, voidReason.trim())
      setVoidingSurvey(null)
      setVoidReason('')
      setFeedbackMsg({ type: 'success', text: 'Survei berhasil dibatalkan (VOID).' })
      loadRecords()
      if (selectedSurveyId === voidingSurvey.id) {
        handleOpenDetail(voidingSurvey.id)
      }
    } catch (err) {
      alert(err.message || 'Gagal membatalkan survei.')
    } finally {
      setVoidSubmitting(false)
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    if (!records.length) {
      alert('Tidak ada data survei untuk diekspor.')
      return
    }

    const headers = ['ID', 'NIK', 'Nama Responden', 'No KK', 'Kepala Keluarga', 'Usia', 'Gender', 'Desa', 'Puskesmas', 'Surveyor', 'Tanggal', 'IKS', 'Status Kesehatan', 'Status Survei']
    const rows = records.map((r) => [
      `"${r.id}"`,
      `"${r.respondent_nik || ''}"`,
      `"${r.respondent_name || ''}"`,
      `"${r.no_kk || ''}"`,
      `"${r.head_of_family || ''}"`,
      r.age ?? '',
      `"${r.gender || ''}"`,
      `"${r.village_name || ''}"`,
      `"${r.district_name || ''}"`,
      `"${r.surveyor_name || ''}"`,
      `"${r.submitted_at || ''}"`,
      r.iks_score ?? '',
      `"${r.health_status || ''}"`,
      `"${r.status || ''}"`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `database_survei_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleFilterChange = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  const handleReset = () => {
    setSearch('')
    setFilters(defaultFilters)
    setPage(1)
  }

  const activeFilterCount = Object.values(filters).filter(Boolean).length + (search ? 1 : 0)

  if (isLoading) {
    return (
      <AdminDataPageSkeleton
        title="Database Survei"
        description="Master data survei hasil pendataan lapangan terverifikasi otomatis."
        icon={<Database size={22} />}
        tableColumnCount={8}
        filterFieldCount={4}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-sm ${
            feedbackMsg.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
            <span>{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="p-1 hover:opacity-75">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-3 bg-teal-100 dark:bg-teal-500/15 text-[#115e59] dark:text-teal-300 rounded-2xl shrink-0">
            <Database size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Database Survei</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Data hasil survei terintegrasi langsung dengan mesin skoring PHS dinamis & inbox intervensi.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {(role === 'admin' || role === 'puskesmas') && (
            <>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-teal-50 dark:bg-teal-500/10 border border-teal-300 dark:border-teal-700/60 text-sm font-semibold text-[#115e59] dark:text-teal-300 hover:bg-teal-100/60 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
              >
                <UploadCloud size={16} />
                Impor
              </button>
              <button
                type="button"
                onClick={() => {
                  if (role === 'puskesmas') navigate('/puskesmas/surveys/new')
                  else if (role === 'admin') navigate('/admin/surveys/new')
                  else navigate('/kader/surveys/new')
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold transition-colors shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Plus size={16} />
                Input Survei
              </button>
            </>
          )}
          <ExportOfficialPhsButton initialFilters={filters} />
          <button
            type="button"
            onClick={() => {
              loadRecords()
              triggerSkeleton()
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <StatCard
          title="Total Survei"
          value={String(stats.total_surveys)}
          subtitle="Survei terkirim pada sistem"
          color="blue"
          icon={<Database size={22} />}
        />
        <StatCard
          title="Status Sehat"
          value={String(stats.healthy_count)}
          subtitle="Perilaku Hidup Sehat"
          color="emerald"
          icon={<CheckCircle2 size={22} />}
        />
        <StatCard
          title="Perlu Intervensi"
          value={String(stats.unhealthy_count)}
          subtitle="Perilaku Hidup Tidak Sehat"
          color="amber"
          icon={<AlertTriangle size={22} />}
        />
        <StatCard
          title="Dibatalkan (VOID)"
          value={String(stats.void_count)}
          subtitle="Survei tidak valid / salah identitas"
          color="teal"
          icon={<Ban size={22} />}
        />
      </div>

      {/* Filter & Table Container */}
      <div className="bg-white dark:bg-slate-800 rounded-[2rem] border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden shadow-sm">
        <FilterBar
          placeholder="Cari NIK, Nama Responden, No KK, Kader..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          leftSlot={
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeFilterCount > 0 ? `${activeFilterCount} filter aktif` : 'Belum ada filter aktif'}
            </div>
          }
        >
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
              showFilters
                ? 'bg-teal-50 border-[#115e59] text-[#115e59] dark:bg-teal-950/40 dark:border-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Filter size={16} />
            Filter Lanjutan
          </button>
        </FilterBar>

        <FilterPanel
          isOpen={showFilters}
          onToggle={() => setShowFilters((value) => !value)}
          onReset={handleReset}
          description="Saring Database Survei berdasarkan periode, Puskesmas, status kesehatan, dan status survei."
          columns={4}
        >
          <SelectField
            label="Periode Survei"
            value={filters.periodId}
            onChange={(value) => handleFilterChange('periodId', value)}
            options={[{ value: '', label: 'Semua Periode' }, ...options.periods.map((p) => ({ value: String(p.id), label: p.name }))]}
          />
          {(role === 'admin' || role === 'dinkes') && (
            <SelectField
              label="Puskesmas"
              value={filters.puskesmasId}
              onChange={(value) => handleFilterChange('puskesmasId', value)}
              options={[{ value: '', label: 'Semua Puskesmas' }, ...options.puskesmas.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          )}
          <SelectField
            label="Status Kesehatan"
            value={filters.healthStatus}
            onChange={(value) => handleFilterChange('healthStatus', value)}
            options={[{ value: '', label: 'Semua Status Kesehatan' }, ...options.healthStatuses]}
          />
          <SelectField
            label="Status Survei"
            value={filters.status}
            onChange={(value) => handleFilterChange('status', value)}
            options={[{ value: '', label: 'Semua Status Survei' }, ...options.statuses]}
          />
          <SelectField
            label="Validasi Puskesmas"
            value={filters.puskesmasValidationStatus}
            onChange={(value) => handleFilterChange('puskesmasValidationStatus', value)}
            options={VALIDATION_FILTER_OPTIONS}
          />
          <SelectField
            label="Validasi Kab/Kota"
            value={filters.dinkesValidationStatus}
            onChange={(value) => handleFilterChange('dinkesValidationStatus', value)}
            options={VALIDATION_FILTER_OPTIONS}
          />
        </FilterPanel>

        <div className="p-6">
          <DataTable
            headers={['Responden & NIK', 'No KK / Kepala Keluarga', 'Wilayah & Faskes', 'Surveyor & Tanggal', 'PHS', 'Status Kesehatan', 'Validasi (PKM / Kab)', 'Tipe / Status', 'Aksi']}
            pagination={meta}
            onPageChange={setPage}
            emptyState="Tidak ada survei yang cocok dengan kriteria filter."
          >
            {records.map((record) => {
              const isHealthy = record.is_healthy
              const isVoid = record.status === 'VOID'
              const isReassessment = record.survey_type === 'REASSESSMENT'

              return (
                <tr key={record.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-800 dark:text-white">{record.respondent_name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{record.respondent_nik}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{record.age} thn / {record.gender}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs text-slate-700 dark:text-slate-300">{record.no_kk}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">KK: {record.head_of_family}</div>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-medium text-slate-700 dark:text-slate-200">{record.village_name}</div>
                    <div className="text-slate-400">{record.district_name}</div>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-medium">{record.surveyor_name}</div>
                    <div className="text-slate-400">{formatDate(record.submitted_at)}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex rounded-xl px-2.5 py-1 text-xs font-bold ${
                        isVoid
                          ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          : isHealthy
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                      }`}
                    >
                      {Number(record.iks_score).toFixed(2)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {isVoid ? (
                      <span className="inline-flex rounded-xl px-2.5 py-1 text-xs font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        VOID
                      </span>
                    ) : isHealthy ? (
                      <span className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <CheckCircle2 size={12} /> Sehat
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                        <XCircle size={12} /> Tidak Sehat
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-xs">
                    {(() => {
                      const pkmMeta = getValidationBadgeMeta(record.puskesmas_validation_status)
                      const dinkesMeta = getValidationBadgeMeta(record.dinkes_validation_status)
                      return (
                        <div className="flex flex-col gap-1.5 items-start">
                          <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${pkmMeta.className}`}>
                            PKM: {pkmMeta.label}
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${dinkesMeta.className}`}>
                            Kab: {dinkesMeta.label}
                          </span>
                        </div>
                      )
                    })()}
                  </td>
                  <td className="px-6 py-4 text-xs">
                    <div className="flex flex-col gap-1 items-start">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          isReassessment
                            ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isReassessment ? 'Penilaian Ulang' : 'Primer'}
                      </span>
                      {record.revision_count > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 font-medium">
                          <History size={11} /> Rev. {record.revision_count}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <TableActionButton
                        icon={<Eye size={15} />}
                        label="Detail"
                        onClick={() => handleOpenDetail(record.id)}
                      />
                      {!isVoid && (role === 'admin' || role === 'puskesmas') && (
                        <button
                          type="button"
                          onClick={() => openValidationModal(record, 'puskesmas')}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:text-teal-300 transition-colors cursor-pointer"
                          title="Validasi Puskesmas"
                        >
                          <ShieldCheck size={14} /> PKM
                        </button>
                      )}
                      {!isVoid && (role === 'admin' || role === 'dinkes') && (
                        <button
                          type="button"
                          onClick={() => openValidationModal(record, 'dinkes')}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 transition-colors cursor-pointer"
                          title="Validasi Kabupaten/Kota"
                        >
                          <ShieldCheck size={14} /> Kab
                        </button>
                      )}
                      {!isVoid && (role === 'admin' || role === 'puskesmas') && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoidingSurvey(record)
                            setVoidReason('')
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                          title="Batalkan Survei (VOID)"
                        >
                          <Ban size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        </div>
      </div>

      {/* Detail Modal */}
      <Modal
        open={Boolean(selectedSurveyId)}
        onClose={() => setSelectedSurveyId(null)}
        title={detailData ? `Detail Survei - ${detailData.respondent?.name}` : 'Detail Survei'}
        description="Ringkasan hasil survei, evaluasi indikator, kasus intervensi, dan jejak revisi."
        size="lg"
        footer={
          <div className="flex justify-between w-full items-center">
            {detailData && detailData.survey?.status !== 'VOID' && (role === 'admin' || role === 'puskesmas') ? (
              <button
                type="button"
                onClick={() => {
                  setVoidingSurvey(detailData.survey)
                  setVoidReason('')
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-xs font-semibold"
              >
                <Ban size={14} /> Batalkan Survei (VOID)
              </button>
            ) : <div />}
            <button
              type="button"
              onClick={() => setSelectedSurveyId(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Tutup
            </button>
          </div>
        }
      >
        {detailLoading ? (
          <div className="py-12 flex justify-center items-center">
            <div className="w-8 h-8 rounded-full border-4 border-teal-500/20 border-t-teal-600 animate-spin" />
          </div>
        ) : detailData ? (
          <div className="space-y-6">
            {/* VOID Banner if voided */}
            {detailData.survey?.status === 'VOID' && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 text-rose-800 dark:text-rose-300">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <ShieldAlert size={18} /> Survei Ini Telah Dibatalkan (VOID)
                </div>
                <div className="text-xs mt-1">
                  Alasan: <strong>{detailData.survey?.void_reason || '-'}</strong>
                </div>
                <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                  Dibatalkan oleh {detailData.survey?.voided_by_user?.full_name || detailData.survey?.voided_by_user?.name || 'Petugas'} pada {formatDate(detailData.survey?.voided_at)}
                </div>
              </div>
            )}

            {/* Profile Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <InfoBlock label="Responden" value={detailData.respondent?.name} />
              <InfoBlock label="NIK" value={detailData.respondent?.nik} />
              <InfoBlock label="No KK" value={detailData.respondent?.household?.no_kk} />
              <InfoBlock label="Kepala Keluarga" value={detailData.respondent?.household?.head_of_family_name} />
              <InfoBlock label="Usia / Gender" value={`${detailData.survey?.age_at_survey} Thn / ${detailData.respondent?.gender}`} />
              <InfoBlock label="Wilayah" value={`${detailData.respondent?.household?.village?.name || '-'}, RT ${detailData.respondent?.household?.rt || '-'}/RW ${detailData.respondent?.household?.rw || '-'}`} />
              <InfoBlock label="Surveyor" value={detailData.survey?.surveyor?.full_name || detailData.survey?.surveyor?.name} />
              <InfoBlock label="Waktu Input" value={formatDate(detailData.survey?.submitted_at)} />
            </div>

            {/* Validation Status Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(() => {
                const pkmMeta = getValidationBadgeMeta(detailData.puskesmas_validation_status)
                const dinkesMeta = getValidationBadgeMeta(detailData.dinkes_validation_status)
                const isVoidDetail = (detailData.status || detailData.survey?.status) === 'VOID'
                return (
                  <>
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-900/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Validasi Puskesmas</span>
                        <span className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${pkmMeta.className}`}>
                          {pkmMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {detailData.puskesmas_validated_by_name
                          ? `Oleh ${detailData.puskesmas_validated_by_name} • ${formatDate(detailData.puskesmas_validated_at)}`
                          : 'Belum ada verifikasi dari Puskesmas.'}
                      </div>
                      {detailData.puskesmas_validation_note && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 rounded-xl px-3 py-2 border border-slate-200/70 dark:border-slate-700">
                          Catatan: {detailData.puskesmas_validation_note}
                        </div>
                      )}
                      {!isVoidDetail && (role === 'admin' || role === 'puskesmas') && (
                        <button
                          type="button"
                          onClick={() => openValidationModal(detailData, 'puskesmas')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <ShieldCheck size={13} /> Ubah Validasi Puskesmas
                        </button>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-900/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Validasi Kabupaten/Kota</span>
                        <span className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${dinkesMeta.className}`}>
                          {dinkesMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {detailData.dinkes_validated_by_name
                          ? `Oleh ${detailData.dinkes_validated_by_name} • ${formatDate(detailData.dinkes_validated_at)}`
                          : 'Belum ada verifikasi dari Dinas Kesehatan.'}
                      </div>
                      {detailData.dinkes_validation_note && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 rounded-xl px-3 py-2 border border-slate-200/70 dark:border-slate-700">
                          Catatan: {detailData.dinkes_validation_note}
                        </div>
                      )}
                      {!isVoidDetail && (role === 'admin' || role === 'dinkes') && (
                        <button
                          type="button"
                          onClick={() => openValidationModal(detailData, 'dinkes')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <ShieldCheck size={13} /> Ubah Validasi Kab/Kota
                        </button>
                      )}
                    </div>
                  </>
                )
              })()}
            </div>

            {/* Indicator Evaluation */}
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Evaluasi Indikator Kesehatan</h4>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="px-4 py-2.5">Indikator</th>
                      <th className="px-4 py-2.5">Applicable?</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(detailData.indicators || []).map((ind, i) => (
                      <tr key={i} className="hover:bg-slate-50/50">
                        <td className="px-4 py-2 font-medium text-slate-800 dark:text-white">{ind.name}</td>
                        <td className="px-4 py-2 text-slate-500">{ind.is_applicable ? 'Ya' : 'Tidak (N/A)'}</td>
                        <td className="px-4 py-2">
                          {!ind.is_applicable ? (
                            <span className="text-slate-400 font-medium">N/A</span>
                          ) : ind.is_healthy ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                              <CheckCircle2 size={13} /> Sehat
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                              <XCircle size={13} /> Gagal
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Linked Cases */}
            {(detailData.cases || []).length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Kasus Intervensi Terkait</h4>
                <div className="space-y-2">
                  {detailData.cases.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-white">{c.indicator_name}</div>
                        <div className="text-slate-500 text-[11px]">
                          Jadwal: {c.scheduled_at ? formatDate(c.scheduled_at) : 'Belum dijadwalkan'}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200 text-[11px]">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Revision Audit History */}
            {(detailData.revisions || []).length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Riwayat Revisi</h4>
                <div className="space-y-2">
                  {detailData.revisions.map((rev, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 text-xs">
                      <div className="flex justify-between font-semibold text-amber-900 dark:text-amber-200">
                        <span>Revisi #{rev.revision_no} oleh {rev.editor_name}</span>
                        <span>{formatDate(rev.created_at)}</span>
                      </div>
                      <div className="mt-1 text-slate-700 dark:text-slate-300">
                        Alasan: {rev.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Validation Modal (Puskesmas / Kabupaten-Kota) */}
      <Modal
        open={Boolean(validatingTarget)}
        onClose={() => {
          if (!validationSubmitting) setValidatingTarget(null)
        }}
        title={
          validatingTarget?.level === 'puskesmas'
            ? 'Validasi Puskesmas'
            : 'Validasi Kabupaten/Kota (Dinkes)'
        }
        description="Tetapkan status validasi untuk data survei ini. Status ini akan langsung tercatat pada laporan Format Resmi PHS."
        size="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={validationSubmitting}
              onClick={() => setValidatingTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="survey-validation-form"
              disabled={validationSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck size={15} />
              {validationSubmitting ? 'Menyimpan...' : 'Simpan Validasi'}
            </button>
          </div>
        }
      >
        {validatingTarget && (
          <form id="survey-validation-form" onSubmit={handleValidationSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                <strong>Responden:</strong>{' '}
                {validatingTarget.survey.respondent_name || validatingTarget.survey.respondent?.name || '-'} (
                {validatingTarget.survey.respondent_nik || validatingTarget.survey.respondent?.nik || '-'})
              </div>
              <div>
                <strong>No KK:</strong>{' '}
                {validatingTarget.survey.no_kk || validatingTarget.survey.respondent?.no_kk || '-'}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Keputusan Validasi <span className="text-rose-500">*</span>
              </label>
              <select
                value={validationDecision}
                onChange={(e) => setValidationDecision(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              >
                <option value="VALID">Valid</option>
                <option value="INVALID">Tidak Valid</option>
                <option value="PENDING">Belum Divalidasi</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Catatan Validasi (Opsional)
              </label>
              <textarea
                rows={3}
                value={validationNote}
                onChange={(e) => setValidationNote(e.target.value)}
                placeholder="Tambahkan catatan verifikasi atau alasan jika data tidak valid..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* VOID Confirmation Modal */}
      <Modal
        open={Boolean(voidingSurvey)}
        onClose={() => setVoidingSurvey(null)}
        title="Konfirmasi Pembatalan Survei (VOID)"
        description="Membatalkan survei akan mengecualikan data ini dari perhitungan IKS terkini dan membatalkan kasus intervensi yang bersumber darinya."
        size="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={voidSubmitting}
              onClick={() => setVoidingSurvey(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={voidSubmitting}
              onClick={handleVoidSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <Ban size={15} />
              {voidSubmitting ? 'Memproses...' : 'Ya, Batalkan Survei (VOID)'}
            </button>
          </div>
        }
      >
        {voidingSurvey && (
          <form onSubmit={handleVoidSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              <div><strong>Responden:</strong> {voidingSurvey.respondent_name || voidingSurvey.respondent?.name} ({voidingSurvey.respondent_nik || voidingSurvey.respondent?.nik})</div>
              <div><strong>No KK:</strong> {voidingSurvey.no_kk || voidingSurvey.respondent?.household?.no_kk}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Alasan Pembatalan <span className="text-rose-500">* (Wajib diisi, min 5 karakter)</span>
              </label>
              <textarea
                rows={3}
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Responden salah orang / salah NIK tidak sesuai KTP lapangan..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* Import Survey Modal */}
      <ImportSurveyModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          loadRecords()
          triggerSkeleton()
        }}
      />
    </div>
  )
}

function SelectField({ label, value, onChange, options }) {
  return (
    <label className="space-y-1.5 text-xs">
      <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/50"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function InfoBlock({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-800">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{label}</div>
      <div className="mt-0.5 text-xs font-medium text-slate-800 dark:text-white truncate">{value || '-'}</div>
    </div>
  )
}
