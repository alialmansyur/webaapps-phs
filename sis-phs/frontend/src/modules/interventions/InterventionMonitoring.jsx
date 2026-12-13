import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Filter,
  HeartPulse,
  History,
  RefreshCcw,
  RotateCcw,
  Search,
  UserCheck,
  UserRoundPlus,
  Users,
  ClipboardCheck,
  X,
} from 'lucide-react'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { InterventionTableModal } from './InterventionTableModal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import {
  cancelCase,
  fetchMonitoringCases,
  fetchMonitoringOptions,
  reassignCase,
  reopenCase,
} from '../../services/api/interventionsApi'
import { getCurrentRole } from '../../services/auth'

const defaultFilters = {
  tab: 'all',
  puskesmasId: '',
  indicatorId: '',
  status: '',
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

export default function InterventionMonitoring() {
  const role = getCurrentRole()
  const { isLoading: isPageLoading, triggerSkeleton } = useAdminPageSkeleton()

  const [data, setData] = useState([])
  const [meta, setMeta] = useState({ page: 1, perPage: 10, total: 0, totalPages: 1 })
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)

  // Options from API
  const [options, setOptions] = useState({
    puskesmas: [],
    kaders: [],
    indicators: [],
  })

  // Selected for Detail Modal
  const [selectedCase, setSelectedCase] = useState(null)
  const [interventionModalCaseId, setInterventionModalCaseId] = useState(null)

  // Reassign Modal State
  const [reassigningCase, setReassigningCase] = useState(null)
  const [selectedKaderId, setSelectedKaderId] = useState('')
  const [reassignSubmitting, setReassignSubmitting] = useState(false)

  // Cancel Modal State
  const [cancelingCase, setCancelingCase] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  // Reopen State
  const [reopeningId, setReopeningId] = useState(null)

  // Toast / Feedback message
  const [feedback, setFeedback] = useState(null)

  // Load lookup options
  useEffect(() => {
    let alive = true
    fetchMonitoringOptions()
      .then((res) => {
        if (!alive) return
        setOptions({
          puskesmas: res.puskesmas || [],
          kaders: res.kaders || [],
          indicators: res.indicators || [],
        })
      })
      .catch((err) => console.error('Failed loading monitoring options', err))

    return () => {
      alive = false
    }
  }, [])

  // Load cases
  const loadCases = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchMonitoringCases({
        page,
        perPage: 10,
        search,
        tab: filters.tab,
        puskesmasId: filters.puskesmasId,
        indicatorId: filters.indicatorId,
        status: filters.status,
      })

      setData(res.data || [])
      setMeta(res.meta || { page: 1, perPage: 10, total: (res.data || []).length, totalPages: 1 })
    } catch (err) {
      console.error('Failed fetching cases', err)
    } finally {
      setLoading(false)
    }
  }, [page, search, filters.tab, filters.puskesmasId, filters.indicatorId, filters.status])

  useEffect(() => {
    loadCases()
  }, [loadCases])

  // Reassign submit
  const handleReassignSubmit = async (e) => {
    e.preventDefault()
    if (!selectedKaderId) {
      alert('Pilih kader pengganti.')
      return
    }

    setReassignSubmitting(true)
    try {
      await reassignCase(reassigningCase.id, selectedKaderId)
      setReassigningCase(null)
      setSelectedKaderId('')
      setFeedback({ type: 'success', text: 'Penugasan kader berhasil diperbarui.' })
      loadCases()
    } catch (err) {
      alert(err.message || 'Gagal mengubah penugasan kader.')
    } finally {
      setReassignSubmitting(false)
    }
  }

  // Cancel submit
  const handleCancelSubmit = async (e) => {
    e.preventDefault()
    if (!cancelReason || cancelReason.trim().length < 5) {
      alert('Alasan pembatalan wajib diisi minimal 5 karakter.')
      return
    }

    setCancelSubmitting(true)
    try {
      await cancelCase(cancelingCase.id, cancelReason.trim())
      setCancelingCase(null)
      setCancelReason('')
      setFeedback({ type: 'success', text: 'Kasus intervensi berhasil dibatalkan.' })
      loadCases()
    } catch (err) {
      alert(err.message || 'Gagal membatalkan kasus.')
    } finally {
      setCancelSubmitting(false)
    }
  }

  // Reopen submit
  const handleReopen = async (caseItem) => {
    if (!confirm(`Buka kembali kasus intervensi untuk ${caseItem.respondent?.name}?`)) {
      return
    }

    setReopeningId(caseItem.id)
    try {
      await reopenCase(caseItem.id)
      setFeedback({ type: 'success', text: 'Kasus berhasil dibuka kembali.' })
      loadCases()
    } catch (err) {
      alert(err.message || 'Gagal membuka kembali kasus.')
    } finally {
      setReopeningId(null)
    }
  }

  // Export CSV
  const handleExport = () => {
    if (!data.length) {
      alert('Tidak ada data kasus untuk diekspor.')
      return
    }

    const headers = ['ID Kasus', 'NIK', 'Nama Responden', 'No KK', 'Puskesmas', 'Desa', 'Indikator Gagal', 'Kader Penanggung Jawab', 'Status', 'Prioritas', 'Jadwal']
    const rows = data.map((c) => [
      `"${c.id}"`,
      `"${c.respondent?.nik || ''}"`,
      `"${c.respondent?.name || ''}"`,
      `"${c.respondent?.household?.no_kk || ''}"`,
      `"${c.puskesmas?.name || ''}"`,
      `"${c.respondent?.household?.village?.name || ''}"`,
      `"${c.indicator?.name || ''}"`,
      `"${c.assigned_kader?.full_name || c.assigned_kader?.name || 'Belum ditugaskan'}"`,
      `"${c.status || ''}"`,
      `"${c.priority || ''}"`,
      `"${c.scheduled_at || ''}"`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `monitoring_intervensi_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleTabChange = (tab) => {
    setFilters((prev) => ({ ...prev, tab }))
    setPage(1)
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

  const activeFilterCount = Object.values(filters).filter((v) => Boolean(v) && v !== 'all').length + (search ? 1 : 0)

  if (isPageLoading) {
    return (
      <AdminDataPageSkeleton
        title="Monitoring Intervensi"
        description="Pantau target, progres kasus intervensi, dan evaluasi hasil."
        icon={<HeartPulse size={22} />}
        tableColumnCount={8}
        filterFieldCount={4}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="p-1 hover:opacity-75">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-3 bg-teal-100 dark:bg-teal-500/15 text-[#115e59] dark:text-teal-300 rounded-2xl">
            <HeartPulse size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Monitoring Intervensi</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Pengawasan kasus intervensi otomatis per indikator dari survei tidak sehat.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              loadCases()
              triggerSkeleton()
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold transition-colors shadow-xs"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Main Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
        {[
          { key: 'all', label: 'Semua Kasus' },
          { key: 'open', label: 'Belum Terjadwal (OPEN)' },
          { key: 'scheduled', label: 'Terjadwal (SCHEDULED)' },
          { key: 'reassess', label: 'Perlu Penilaian Ulang' },
          { key: 'closed', label: 'Selesai / Dibatalkan' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleTabChange(tab.key)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              filters.tab === tab.key
                ? 'bg-[#115e59] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table Container */}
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
          description="Saring kasus intervensi berdasarkan Puskesmas, indikator masalah, atau status spesifik."
          columns={3}
        >
          {role === 'admin' && (
            <SelectField
              label="Puskesmas"
              value={filters.puskesmasId}
              onChange={(value) => handleFilterChange('puskesmasId', value)}
              options={[{ value: '', label: 'Semua Puskesmas' }, ...options.puskesmas.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          )}
          <SelectField
            label="Indikator Masalah"
            value={filters.indicatorId}
            onChange={(value) => handleFilterChange('indicatorId', value)}
            options={[{ value: '', label: 'Semua Indikator' }, ...options.indicators.map((ind) => ({ value: String(ind.id), label: ind.name }))]}
          />
          <SelectField
            label="Status Spesifik"
            value={filters.status}
            onChange={(value) => handleFilterChange('status', value)}
            options={[
              { value: '', label: 'Semua Status' },
              { value: 'OPEN', label: 'OPEN (Belum Terjadwal)' },
              { value: 'SCHEDULED', label: 'SCHEDULED (Terjadwal)' },
              { value: 'AWAITING_REASSESSMENT', label: 'AWAITING_REASSESSMENT' },
              { value: 'RESOLVED', label: 'RESOLVED (Tuntas Sehat)' },
              { value: 'CANCELLED', label: 'CANCELLED (Dibatalkan)' },
            ]}
          />
        </FilterPanel>

        <div className="p-6">
          <DataTable
            headers={[
              'Responden & NIK',
              'Indikator Gagal',
              'Wilayah / Puskesmas',
              'Kader Bertanggung Jawab',
              'Prioritas',
              'Status Kasus',
              'Jadwal',
              'Aksi',
            ]}
            pagination={meta}
            onPageChange={setPage}
            emptyState="Tidak ada kasus intervensi yang cocok dengan filter."
          >
            {data.map((c) => {
              const isOverdue = c.is_overdue
              const isClosed = ['RESOLVED', 'CANCELLED', 'CORRECTED'].includes(c.status)

              return (
                <tr key={c.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-800 dark:text-white">
                      {c.respondent?.name || c.respondent_name || '-'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {c.respondent?.nik || c.respondent_nik || '-'}
                    </div>
                    <div className="text-xs text-slate-400">
                      KK: {c.respondent?.household?.head_of_family_name || c.head_of_family || '-'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-block px-2.5 py-1 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {c.indicator?.name || c.indicator_name}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-medium text-slate-700 dark:text-slate-200">
                      {c.respondent?.household?.village?.name || c.village_name || '-'}
                    </div>
                    <div className="text-slate-400">{c.puskesmas?.name || c.puskesmas_name || '-'}</div>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    {(c.assigned_kader || c.kader_name) ? (
                      <div className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1">
                        <UserCheck size={13} className="text-teal-600" />
                        {c.assigned_kader?.full_name || c.assigned_kader?.name || c.kader_name}
                      </div>
                    ) : (
                      <span className="text-amber-600 font-semibold italic text-[11px]">Belum Ditugaskan</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                        c.priority === 'TINGGI'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                          : c.priority === 'SEDANG'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {c.priority}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1 items-start">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-xl text-xs font-bold ${
                          c.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : c.status === 'CANCELLED'
                            ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            : c.status === 'AWAITING_REASSESSMENT'
                            ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300'
                            : c.status === 'SCHEDULED'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                        }`}
                      >
                        {c.status}
                      </span>
                      {isOverdue && (
                        <span className="text-[10px] font-bold text-rose-600 flex items-center gap-0.5">
                          <AlertTriangle size={10} /> Terlambat
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                    {c.scheduled_at ? formatDate(c.scheduled_at) : <span className="text-slate-400">-</span>}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <TableActionButton
                        icon={<ClipboardCheck size={15} />}
                        label={c.status === 'RESOLVED' ? 'Detail Selesai' : 'Detail & Intervensi'}
                        onClick={() => setInterventionModalCaseId(c.id)}
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedCase(c)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Info Profil & Kasus"
                      >
                        <Eye size={15} />
                      </button>
                      {!isClosed && (role === 'admin' || role === 'puskesmas') && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setReassigningCase(c)
                              setSelectedKaderId(c.assigned_kader_id ? String(c.assigned_kader_id) : '')
                            }}
                            className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors"
                            title="Tugaskan / Reassign Kader"
                          >
                            <UserRoundPlus size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCancelingCase(c)
                              setCancelReason('')
                            }}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                            title="Batalkan Kasus"
                          >
                            <Ban size={15} />
                          </button>
                        </>
                      )}
                      {c.status === 'CANCELLED' && (role === 'admin' || role === 'puskesmas') && (
                        <button
                          type="button"
                          disabled={reopeningId === c.id}
                          onClick={() => handleReopen(c)}
                          className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors disabled:opacity-50"
                          title="Buka Kembali Kasus"
                        >
                          <RotateCcw size={15} />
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
        open={Boolean(selectedCase)}
        onClose={() => setSelectedCase(null)}
        title={selectedCase ? `Detail Kasus Intervensi #${selectedCase.id}` : 'Detail Kasus'}
        description="Informasi responden, indikator masalah, riwayat kunjungan kader, dan log status."
        size="lg"
        footer={
          <button
            type="button"
            onClick={() => setSelectedCase(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Tutup
          </button>
        }
      >
        {selectedCase ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <InfoBlock label="Responden" value={selectedCase.respondent?.name} />
              <InfoBlock label="NIK" value={selectedCase.respondent?.nik} />
              <InfoBlock label="Indikator Masalah" value={selectedCase.indicator?.name} />
              <InfoBlock label="Status" value={selectedCase.status} />
              <InfoBlock label="Prioritas" value={selectedCase.priority} />
              <InfoBlock label="Kader" value={selectedCase.assigned_kader?.full_name || selectedCase.assigned_kader?.name || 'Belum ditugaskan'} />
              <InfoBlock label="Puskesmas" value={selectedCase.puskesmas?.name} />
              <InfoBlock label="Jadwal Kunjungan" value={formatDate(selectedCase.scheduled_at)} />
            </div>

            {selectedCase.cancel_reason && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 text-xs">
                <strong>Alasan Pembatalan:</strong> {selectedCase.cancel_reason}
              </div>
            )}

            {/* Riwayat Kunjungan */}
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Riwayat Pelaksanaan Kunjungan</h4>
              {(selectedCase.visits || []).length === 0 ? (
                <div className="p-4 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
                  Belum ada kunjungan kader yang tercatat.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedCase.visits.map((v) => (
                    <div key={v.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="flex justify-between font-semibold text-slate-800 dark:text-white">
                        <span>Kunjungan oleh {v.kader?.full_name || v.kader?.name}</span>
                        <span>{formatDate(v.visit_date)}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        <strong>Tindakan:</strong> {v.action_taken || '-'}
                      </div>
                      {v.respondent_condition && (
                        <div className="text-slate-600 dark:text-slate-300">
                          <strong>Kondisi:</strong> {v.respondent_condition}
                        </div>
                      )}
                      {v.marks_done ? (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                          Intervensi Selesai (Menunggu Penilaian Ulang)
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Reassign Modal */}
      <Modal
        open={Boolean(reassigningCase)}
        onClose={() => setReassigningCase(null)}
        title="Penugasan Kader"
        description="Pilih kader yang bertanggung jawab untuk melaksanakan intervensi pada kasus ini."
        size="sm"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={reassignSubmitting}
              onClick={() => setReassigningCase(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={reassignSubmitting}
              onClick={handleReassignSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              <UserCheck size={15} />
              {reassignSubmitting ? 'Menyimpan...' : 'Simpan Penugasan'}
            </button>
          </div>
        }
      >
        {reassigningCase && (
          <form onSubmit={handleReassignSubmit} className="space-y-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <div><strong>Responden:</strong> {reassigningCase.respondent?.name}</div>
              <div><strong>Indikator:</strong> {reassigningCase.indicator?.name}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Pilih Kader Wilayah
              </label>
              <select
                required
                value={selectedKaderId}
                onChange={(e) => setSelectedKaderId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              >
                <option value="">-- Pilih Kader --</option>
                {options.kaders.map((k) => (
                  <option key={k.id} value={String(k.id)}>
                    {k.name} ({k.village_name || 'Desa'})
                  </option>
                ))}
              </select>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelingCase)}
        onClose={() => setCancelingCase(null)}
        title="Batalkan Kasus Intervensi"
        description="Kasus dapat dibatalkan apabila responden telah pindah domisili, meninggal, atau kondisi non-relevan lainnya."
        size="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={cancelSubmitting}
              onClick={() => setCancelingCase(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={cancelSubmitting}
              onClick={handleCancelSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              <Ban size={15} />
              {cancelSubmitting ? 'Memproses...' : 'Ya, Batalkan Kasus'}
            </button>
          </div>
        }
      >
        {cancelingCase && (
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <div><strong>Responden:</strong> {cancelingCase.respondent?.name}</div>
              <div><strong>Indikator:</strong> {cancelingCase.indicator?.name}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Alasan Pembatalan <span className="text-rose-500">* (min 5 karakter)</span>
              </label>
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Contoh: Responden telah pindah domisili luar wilayah sejak bulan lalu..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* Core Table-based Quick Intervention Modal */}
      <InterventionTableModal
        isOpen={Boolean(interventionModalCaseId)}
        caseId={interventionModalCaseId}
        isMonitoring={true}
        onClose={() => setInterventionModalCaseId(null)}
        onSuccess={(res) => {
          setFeedback({
            type: 'success',
            text: res.message || 'Intervensi edukasi berhasil disimpan.',
          })
          loadCases()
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
