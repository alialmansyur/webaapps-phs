import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  History,
  Info,
  ListTodo,
  RefreshCcw,
  ClipboardCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { Modal } from '../../components/ui/Modal'
import { InterventionTableModal } from './InterventionTableModal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import {
  fetchKaderCases,
  fetchReassessForm,
  recordCaseVisit,
  scheduleCase,
  submitReassess,
} from '../../services/api/interventionsApi'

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

export default function InterventionSchedule() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') || 'perlu_tindakan'

  const { isLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [activeTab, setActiveTab] = useState(initialTab)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [data, setData] = useState([])
  const [meta, setMeta] = useState(null)
  const [isFetching, setIsFetching] = useState(false)
  const [feedback, setFeedback] = useState(null)

  // Selected Record for Detail Modal
  const [selectedCase, setSelectedCase] = useState(null)
  const [interventionModalCaseId, setInterventionModalCaseId] = useState(null)

  // Schedule Modal State
  const [scheduleModalCase, setScheduleModalCase] = useState(null)
  const [scheduledAt, setScheduledAt] = useState('')
  const [scheduleNotes, setScheduleNotes] = useState('')
  const [isScheduling, setIsScheduling] = useState(false)

  // Visit Modal State
  const [visitModalCase, setVisitModalCase] = useState(null)
  const [visitDate, setVisitDate] = useState('')
  const [actionTaken, setActionTaken] = useState('')
  const [respondentCondition, setRespondentCondition] = useState('')
  const [marksDone, setMarksDone] = useState(false)
  const [visitNotes, setVisitNotes] = useState('')
  const [isRecordingVisit, setIsRecordingVisit] = useState(false)

  // Reassessment Modal State
  const [reassessModalCase, setReassessModalCase] = useState(null)
  const [reassessFormData, setReassessFormData] = useState(null)
  const [reassessAnswers, setReassessAnswers] = useState({})
  const [reassessNotes, setReassessNotes] = useState('')
  const [reassessLoading, setReassessLoading] = useState(false)
  const [isReassessing, setIsReassessing] = useState(false)

  // Sync tab with URL
  useEffect(() => {
    const tabFromUrl = searchParams.get('tab')
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl)
    }
  }, [searchParams])

  const loadData = useCallback(async () => {
    setIsFetching(true)
    try {
      const response = await fetchKaderCases({
        page,
        perPage: 10,
        search,
        tab: activeTab,
      })
      setData(response.data || [])
      setMeta(
        response.meta || {
          page: 1,
          perPage: 10,
          total: (response.data || []).length,
          totalPages: 1,
        }
      )
    } catch (err) {
      console.error('Failed loading kader cases', err)
    } finally {
      setIsFetching(false)
    }
  }, [page, search, activeTab])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey)
    setPage(1)
    setSearchParams({ tab: tabKey })
  }

  // Handle Schedule Submit
  const handleScheduleSubmit = async (e) => {
    e.preventDefault()
    if (!scheduledAt) {
      alert('Pilih tanggal dan jam rencana kunjungan.')
      return
    }

    setIsScheduling(true)
    try {
      await scheduleCase(scheduleModalCase.id, {
        scheduled_at: scheduledAt,
        notes: scheduleNotes,
      })
      setFeedback({ type: 'success', text: 'Jadwal kunjungan berhasil disimpan.' })
      setScheduleModalCase(null)
      setScheduledAt('')
      setScheduleNotes('')
      loadData()
      handleTabChange('terjadwal')
    } catch (err) {
      alert(err.message || 'Gagal menyimpan jadwal.')
    } finally {
      setIsScheduling(false)
    }
  }

  // Handle Record Visit Submit
  const handleVisitSubmit = async (e) => {
    e.preventDefault()
    if (!actionTaken || actionTaken.trim().length < 3) {
      alert('Tindakan / edukasi yang diberikan wajib diisi.')
      return
    }

    setIsRecordingVisit(true)
    try {
      const res = await recordCaseVisit(visitModalCase.id, {
        visit_date: visitDate || new Date().toISOString(),
        action_taken: actionTaken,
        respondent_condition: respondentCondition,
        marks_done: marksDone,
        notes: visitNotes,
      })

      setFeedback({
        type: 'success',
        text: marksDone
          ? 'Kunjungan dicatat dan kasus siap untuk Penilaian Ulang.'
          : 'Catatan kunjungan berhasil disimpan.',
      })
      setVisitModalCase(null)
      setActionTaken('')
      setRespondentCondition('')
      setMarksDone(false)
      setVisitNotes('')
      loadData()
      if (marksDone) {
        handleTabChange('perlu_penilaian_ulang')
      }
    } catch (err) {
      alert(err.message || 'Gagal mencatat kunjungan.')
    } finally {
      setIsRecordingVisit(false)
    }
  }

  // Open Reassess Modal
  const handleOpenReassess = async (caseItem) => {
    setReassessModalCase(caseItem)
    setReassessLoading(true)
    setReassessAnswers({})
    setReassessNotes('')
    try {
      const res = await fetchReassessForm(caseItem.id)
      setReassessFormData(res)
      // Pre-fill answers with existing values if available
      const initial = {}
      ;(res.questions || []).forEach((q) => {
        initial[q.item_id] = q.current_answer || ''
      })
      setReassessAnswers(initial)
    } catch (err) {
      alert(err.message || 'Gagal memuat formulir penilaian ulang.')
      setReassessModalCase(null)
    } finally {
      setReassessLoading(false)
    }
  }

  // Submit Reassessment
  const handleReassessSubmit = async (e) => {
    e.preventDefault()
    if (!reassessFormData || !reassessFormData.questions) return

    const unanswered = reassessFormData.questions.find((q) => !reassessAnswers[q.item_id])
    if (unanswered) {
      alert(`Mohon jawab pertanyaan: "${unanswered.question_text}"`)
      return
    }

    const payload = {
      responses: Object.entries(reassessAnswers).map(([itemId, val]) => ({
        question_item_id: Number(itemId),
        answer: val,
      })),
      notes: reassessNotes,
    }

    setIsReassessing(true)
    try {
      const res = await submitReassess(reassessModalCase.id, payload)
      const isResolved = res.case_status === 'RESOLVED'
      setFeedback({
        type: isResolved ? 'success' : 'info',
        text: isResolved
          ? `Selamat! Indikator ${res.indicator_name} teratasi dan status responden diperbarui menjadi SEHAT.`
          : `Penilaian ulang selesai. Responden belum memenuhi kriteria sehat, kasus tetap dibuka untuk pembinaan lanjutan.`,
      })
      setReassessModalCase(null)
      loadData()
      if (isResolved) {
        handleTabChange('riwayat')
      }
    } catch (err) {
      alert(err.message || 'Gagal menyimpan penilaian ulang.')
    } finally {
      setIsReassessing(false)
    }
  }

  if (isLoading) {
    return (
      <AdminDataPageSkeleton
        title="Jadwal & Inbox Intervensi"
        description="Kelola jadwal kunjungan dan tindak lanjut edukasi responden."
        icon={<CalendarClock size={22} />}
        tableColumnCount={7}
        filterFieldCount={1}
        statCount={0}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300'
              : feedback.type === 'info'
              ? 'bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle size={18} />
            ) : feedback.type === 'info' ? (
              <Info size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="p-1 hover:opacity-75">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-start gap-3">
          <div className="master-primary-icon p-3">
            <CalendarClock size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Jadwal & Inbox Intervensi</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Daftar kasus intervensi responden yang ditugaskan kepada Anda per indikator masalah.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            loadData()
            triggerSkeleton()
          }}
          className="inline-flex items-center gap-2 self-start rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCcw size={16} />
          Refresh
        </button>
      </div>

      {/* 4 Standard Inbox Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {[
          { key: 'perlu_tindakan', label: 'Perlu Tindakan (OPEN)' },
          { key: 'terjadwal', label: 'Terjadwal (SCHEDULED)' },
          { key: 'perlu_penilaian_ulang', label: 'Perlu Penilaian Ulang' },
          { key: 'riwayat', label: 'Selesai / Riwayat' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleTabChange(tab.key)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              activeTab === tab.key
                ? 'bg-[#115e59] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table Container */}
      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari nama sasaran atau NIK..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          leftSlot={
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total {meta ? meta.total : 0} kasus pada tab ini
            </div>
          }
        />

        <div className="p-6">
          <DataTable
            headers={[
              'Responden & NIK',
              'Indikator Gagal',
              'Wilayah',
              'Prioritas',
              'Status Kasus',
              'Jadwal',
              'Aksi',
            ]}
            pagination={meta}
            onPageChange={setPage}
            emptyState="Tidak ada kasus intervensi pada tab ini."
          >
            {data.map((c) => {
              const isOverdue = c.is_overdue

              return (
                <tr key={c.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-800 dark:text-white">{c.respondent?.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{c.respondent?.nik}</div>
                    <div className="text-xs text-slate-400">KK: {c.respondent?.household?.head_of_family_name}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-block px-2.5 py-1 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {c.indicator?.name}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-medium text-slate-700 dark:text-slate-200">
                      {c.respondent?.household?.village?.name || '-'}
                    </div>
                    <div className="text-slate-400">
                      RT {c.respondent?.household?.rt || '-'}/RW {c.respondent?.household?.rw || '-'}
                    </div>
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
                          <AlertCircle size={10} /> Terlambat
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
                        icon={<Eye size={15} />}
                        label="Detail"
                        onClick={() => setSelectedCase(c)}
                      />

                      {/* Primary Action: Intervensi Edukasi (Modal Tabel) */}
                      {c.status !== 'RESOLVED' && c.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => setInterventionModalCaseId(c.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#115e59] hover:bg-teal-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                          title="Buka Modal Intervensi Edukasi"
                        >
                          <ClipboardCheck size={13} /> Intervensi
                        </button>
                      )}

                      {c.status === 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => setInterventionModalCaseId(c.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                          title="Lihat Intervensi Selesai"
                        >
                          <CheckCircle2 size={13} /> Selesai
                        </button>
                      )}

                      {/* Tab: Perlu Tindakan -> Jadwalkan */}
                      {c.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleModalCase(c)
                            setScheduledAt('')
                            setScheduleNotes('')
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/30 text-[#115e59] dark:text-teal-300 text-xs font-bold transition-colors"
                        >
                          <Calendar size={13} /> Jadwalkan
                        </button>
                      )}

                      {/* Tab: Terjadwal -> Catat Kunjungan */}
                      {c.status === 'SCHEDULED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setVisitModalCase(c)
                            setVisitDate(new Date().toISOString().substring(0, 16))
                            setActionTaken('')
                            setRespondentCondition('')
                            setMarksDone(false)
                            setVisitNotes('')
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-bold transition-colors"
                        >
                          <ListTodo size={13} /> Catat Kunjungan
                        </button>
                      )}

                      {/* Tab: Perlu Penilaian Ulang -> Form Reassessment */}
                      {c.status === 'AWAITING_REASSESSMENT' && (
                        <button
                          type="button"
                          onClick={() => handleOpenReassess(c)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 text-xs font-bold transition-colors"
                        >
                          <FileCheck size={13} /> Penilaian Ulang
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
        title={selectedCase ? `Detail Kasus #${selectedCase.id}` : 'Detail'}
        description="Detail responden, indikator masalah, dan riwayat kunjungan kader."
        size="lg"
        footer={
          <button
            type="button"
            onClick={() => setSelectedCase(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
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
              <InfoBlock label="No KK" value={selectedCase.respondent?.household?.no_kk} />
              <InfoBlock label="Indikator Masalah" value={selectedCase.indicator?.name} />
              <InfoBlock label="Status" value={selectedCase.status} />
              <InfoBlock label="Prioritas" value={selectedCase.priority} />
              <InfoBlock label="Jadwal Rencana" value={formatDate(selectedCase.scheduled_at)} />
              <InfoBlock label="Waktu Dibuat" value={formatDate(selectedCase.created_at)} />
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Riwayat Kunjungan</h4>
              {(selectedCase.visits || []).length === 0 ? (
                <div className="p-4 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
                  Belum ada kunjungan yang dicatat.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedCase.visits.map((v) => (
                    <div key={v.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="flex justify-between font-semibold text-slate-800 dark:text-white">
                        <span>Kunjungan: {formatDate(v.visit_date)}</span>
                        {v.marks_done ? (
                          <span className="text-purple-600 font-bold">Siap Penilaian Ulang</span>
                        ) : null}
                      </div>
                      <div><strong>Tindakan / Edukasi:</strong> {v.action_taken}</div>
                      {v.respondent_condition && <div><strong>Kondisi:</strong> {v.respondent_condition}</div>}
                      {v.notes && <div className="text-slate-500">Catatan: {v.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Schedule Modal */}
      <Modal
        open={Boolean(scheduleModalCase)}
        onClose={() => setScheduleModalCase(null)}
        title="Jadwalkan Kunjungan Intervensi"
        description="Tentukan waktu rencana kunjungan ke rumah responden untuk edukasi/tindakan."
        size="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={isScheduling}
              onClick={() => setScheduleModalCase(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isScheduling}
              onClick={handleScheduleSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              <Calendar size={15} />
              {isScheduling ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        }
      >
        {scheduleModalCase && (
          <form onSubmit={handleScheduleSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
              <div><strong>Sasaran:</strong> {scheduleModalCase.respondent?.name} ({scheduleModalCase.respondent?.nik})</div>
              <div><strong>Indikator Gagal:</strong> {scheduleModalCase.indicator?.name}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Waktu Rencana Kunjungan <span className="text-rose-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Catatan Rencana Kunjungan (Opsional)
              </label>
              <textarea
                rows={2}
                value={scheduleNotes}
                onChange={(e) => setScheduleNotes(e.target.value)}
                placeholder="Contoh: Kunjungan sore hari saat responden ada di rumah..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* Record Visit Modal */}
      <Modal
        open={Boolean(visitModalCase)}
        onClose={() => setVisitModalCase(null)}
        title="Catat Pelaksanaan Kunjungan"
        description="Dokumentasikan tindakan edukasi dan perkembangan kondisi sasaran."
        size="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={isRecordingVisit}
              onClick={() => setVisitModalCase(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isRecordingVisit}
              onClick={handleVisitSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              <CheckCircle2 size={15} />
              {isRecordingVisit ? 'Menyimpan...' : 'Simpan Kunjungan'}
            </button>
          </div>
        }
      >
        {visitModalCase && (
          <form onSubmit={handleVisitSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
              <div><strong>Sasaran:</strong> {visitModalCase.respondent?.name}</div>
              <div><strong>Indikator:</strong> {visitModalCase.indicator?.name}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Tanggal & Waktu Kunjungan <span className="text-rose-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Tindakan & Edukasi yang Diberikan <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="Contoh: Edukasi bahaya hipertensi, pantau konsumsi obat harian, dan anjuran cek tensi rutin..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Kondisi Responden Saat Dikunjungi
              </label>
              <input
                type="text"
                value={respondentCondition}
                onChange={(e) => setRespondentCondition(e.target.value)}
                placeholder="Contoh: Tekanan darah 135/85, sudah mulai minum obat rutin..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>

            <div className="p-3 rounded-xl border border-purple-200 bg-purple-50/50 dark:bg-purple-950/20">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marksDone}
                  onChange={(e) => setMarksDone(e.target.checked)}
                  className="mt-0.5 rounded text-purple-600 focus:ring-purple-500"
                />
                <div className="text-xs">
                  <div className="font-bold text-purple-900 dark:text-purple-200">
                    Tandai Edukasi / Intervensi Selesai (Siap Penilaian Ulang)
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                    Centang ini jika pembinaan selesai dan sasaran siap untuk dievaluasi ulang status kesehatannya.
                  </div>
                </div>
              </label>
            </div>
          </form>
        )}
      </Modal>

      {/* Reassessment Modal */}
      <Modal
        open={Boolean(reassessModalCase)}
        onClose={() => setReassessModalCase(null)}
        title="Survei Penilaian Ulang (Reassessment)"
        description="Jawab pertanyaan terkait indikator yang diintervensi. Mesin skoring matrix akan mengevaluasi status kesehatan secara otomatis."
        size="lg"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              disabled={isReassessing}
              onClick={() => setReassessModalCase(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isReassessing || reassessLoading}
              onClick={handleReassessSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              <CheckCircle2 size={15} />
              {isReassessing ? 'Mengevaluasi...' : 'Kirim Penilaian Ulang'}
            </button>
          </div>
        }
      >
        {reassessLoading ? (
          <div className="py-12 flex justify-center items-center">
            <div className="w-8 h-8 rounded-full border-4 border-purple-500/20 border-t-purple-600 animate-spin" />
          </div>
        ) : reassessFormData ? (
          <form onSubmit={handleReassessSubmit} className="space-y-5">
            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 text-xs text-purple-900 dark:text-purple-200">
              <div><strong>Sasaran:</strong> {reassessFormData.respondent?.name} ({reassessFormData.respondent?.nik})</div>
              <div><strong>Indikator:</strong> {reassessFormData.indicator?.name}</div>
            </div>

            <div className="space-y-4">
              {(reassessFormData.questions || []).map((q, idx) => (
                <div key={q.item_id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-white">
                    {idx + 1}. {q.question_text}
                  </div>
                  {q.help_text && (
                    <div className="text-[11px] text-slate-500">{q.help_text}</div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {(q.options || []).map((opt) => {
                      const isSelected = reassessAnswers[q.item_id] === opt.value
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setReassessAnswers((prev) => ({
                              ...prev,
                              [q.item_id]: opt.value,
                            }))
                          }
                          className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                            isSelected
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Catatan Penilaian Ulang (Opsional)
              </label>
              <textarea
                rows={2}
                value={reassessNotes}
                onChange={(e) => setReassessNotes(e.target.value)}
                placeholder="Catatan tambahan hasil evaluasi ulang..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/50"
              />
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Core Table-based Intervention Modal */}
      <InterventionTableModal
        isOpen={Boolean(interventionModalCaseId)}
        caseId={interventionModalCaseId}
        onClose={() => setInterventionModalCaseId(null)}
        onSuccess={(res) => {
          setFeedback({
            type: 'success',
            text: res.message || 'Intervensi edukasi berhasil disimpan.',
          })
          loadData()
        }}
      />
    </div>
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
