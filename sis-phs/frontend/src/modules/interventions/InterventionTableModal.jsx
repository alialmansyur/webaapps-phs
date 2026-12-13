import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  HeartPulse,
  Info,
  Loader2,
  Save,
  User,
  X,
} from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { fetchCaseTableData, submitQuickResolve } from '../../services/api/interventionsApi'

export function InterventionTableModal({
  isOpen,
  onClose,
  caseId,
  onSuccess,
  isMonitoring = false,
}) {
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const [respondent, setRespondent] = useState(null)
  const [survey, setSurvey] = useState(null)
  const [items, setItems] = useState([])
  const [logs, setLogs] = useState([])
  const [generalNotes, setGeneralNotes] = useState('')

  useEffect(() => {
    if (!isOpen || !caseId) return

    let alive = true
    setLoading(true)
    setError(null)

    fetchCaseTableData(caseId, isMonitoring)
      .then((res) => {
        if (!alive) return
        setRespondent(res.respondent || null)
        setSurvey(res.survey || null)
        setLogs(res.logs || [])
        // If there is only 1 item and it's not yet resolved, pre-check it for convenience
        const loadedItems = (res.items || []).map((it) => ({
          ...it,
          date: it.date || new Date().toISOString().substring(0, 10),
          action_taken: it.action_taken || it.education_action || '',
          checked: it.is_resolved ? true : ((res.items || []).length === 1 ? true : false),
        }))
        setItems(loadedItems)
      })
      .catch((err) => {
        if (!alive) return
        setError(err.message || 'Gagal memuat data intervensi.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [isOpen, caseId, isMonitoring])

  const handleToggleCheck = (indicatorId) => {
    setItems((prev) =>
      prev.map((item) =>
        item.indicator_id === indicatorId
          ? { ...item, checked: !item.checked }
          : item
      )
    )
  }

  const handleActionChange = (indicatorId, value) => {
    setItems((prev) =>
      prev.map((item) =>
        item.indicator_id === indicatorId
          ? { ...item, action_taken: value }
          : item
      )
    )
  }

  const handleDateChange = (indicatorId, value) => {
    setItems((prev) =>
      prev.map((item) =>
        item.indicator_id === indicatorId
          ? { ...item, date: value }
          : item
      )
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    const checkedItems = items.filter((it) => it.checked)
    if (checkedItems.length === 0) {
      alert('Silakan centang minimal satu indikator/kategori soal yang telah dilakukan intervensi edukasi.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const payload = {
        items: items.map((it) => ({
          indicator_id: it.indicator_id,
          checked: Boolean(it.checked),
          date: it.date,
          action_taken: it.action_taken,
        })),
        general_notes: generalNotes,
      }

      const res = await submitQuickResolve(caseId, payload, isMonitoring)
      onSuccess?.(res)
      onClose?.()
    } catch (err) {
      setError(err.message || 'Gagal menyimpan intervensi.')
    } finally {
      setSubmitting(false)
    }
  }

  const checkedCount = items.filter((it) => it.checked).length

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="xl"
      title="Intervensi Edukasi Perilaku Sehat"
      description="Lakukan intervensi edukasi pada kategori indikator yang belum memenuhi standar kesehatan keluarga."
      footer={
        <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {checkedCount > 0 ? (
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={14} /> {checkedCount} indikator siap disesuaikan ke matrix sehat
              </span>
            ) : (
              <span>Pilih & centang kategori yang telah diedukasi.</span>
            )}
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting || loading || checkedCount === 0}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#115e59] hover:bg-teal-800 text-white text-sm font-semibold transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  Simpan Intervensi ({checkedCount})
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Error Alert */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="p-1 hover:opacity-75">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Loading Spinner */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 size={32} className="animate-spin text-[#115e59]" />
            <p className="text-sm font-medium">Memuat data kategori indikator sasaran...</p>
          </div>
        ) : (
          <>
            {/* Respondent Profile Card */}
            {respondent && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-teal-100 text-[#115e59] dark:bg-teal-950/50 dark:text-teal-300">
                      <User size={18} />
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                        <span>{respondent.name || 'Nama Sasaran'}</span>
                        <span className="text-xs px-2 py-0.5 rounded font-normal bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                          NIK: {respondent.nik || '-'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        KK: {respondent.head_of_family || '-'} ({respondent.no_kk || '-'})
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-right text-slate-500 dark:text-slate-400">
                    <div>
                      {respondent.village ? `${respondent.village}, ` : ''}{respondent.district || ''}
                    </div>
                    <div>
                      {respondent.age ? `${respondent.age} Tahun` : ''} {respondent.gender === 'L' ? '• Laki-laki' : respondent.gender === 'P' ? '• Perempuan' : ''}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <HeartPulse size={14} className="text-[#115e59]" />
                  <span>Ditemukan perilaku yang belum memenuhi standar kesehatan keluarga dan memerlukan intervensi edukasi.</span>
                </div>
              </div>
            )}

            {/* Core Table: Kategori Soal | Edukasi | Tanggal | Centang */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <th className="px-4 py-3.5 w-1/4">Kategori Soal / Indikator</th>
                    <th className="px-4 py-3.5 w-5/12">Edukasi / Rencana Tindakan</th>
                    <th className="px-4 py-3.5 w-2/12">Tanggal</th>
                    <th className="px-4 py-3.5 w-2/12 text-center">Centang (Jika Sudah)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                        Tidak ada indikator yang memerlukan intervensi.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const isChecked = Boolean(item.checked)
                      const isAlreadyResolved = item.is_resolved

                      return (
                        <tr
                          key={item.indicator_id}
                          className={`transition-colors ${
                            isChecked
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          {/* Col 1: Kategori Soal / Soal Induk */}
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-start gap-2">
                              <div>
                                <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                                  <span>{item.category_name}</span>
                                  {isAlreadyResolved ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold">
                                      Tuntas Sehat
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-bold">
                                      Perlu Intervensi
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2" title={item.question_text}>
                                  <span className="text-[11px] text-slate-400 font-semibold">[{item.question_code}]</span> {item.question_text}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Col 2: Edukasi / Rencana Tindakan */}
                          <td className="px-4 py-3.5 align-top">
                            <textarea
                              rows={2}
                              value={item.action_taken || ''}
                              onChange={(e) => handleActionChange(item.indicator_id, e.target.value)}
                              placeholder="Masukkan tindakan edukasi yang diberikan..."
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/50 leading-relaxed"
                            />
                          </td>

                          {/* Col 3: Tanggal (Otomatis) */}
                          <td className="px-4 py-3.5 align-top">
                            <div className="relative">
                              <input
                                type="date"
                                value={item.date || ''}
                                onChange={(e) => handleDateChange(item.indicator_id, e.target.value)}
                                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                              />
                              <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                                <Clock size={10} /> Tanggal edukasi
                              </div>
                            </div>
                          </td>

                          {/* Col 4: Centang (Jika Sudah) */}
                          <td className="px-4 py-3.5 align-top text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleCheck(item.indicator_id)}
                              className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                isChecked
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/30'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-700'
                              }`}
                            >
                              {isChecked ? (
                                <>
                                  <Check size={14} className="stroke-[3]" />
                                  <span>Sudah Dilakukan</span>
                                </>
                              ) : (
                                <>
                                  <span className="w-3.5 h-3.5 rounded border border-slate-400 dark:border-slate-500 inline-block" />
                                  <span>Centang</span>
                                </>
                              )}
                            </button>
                            <div className="text-[10px] text-slate-400 mt-1">
                              {isChecked ? 'Matriks diset SEHAT' : 'Klik jika tuntas'}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Explanation Note / Alert */}
            <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/80 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2.5 leading-relaxed">
              <Info size={16} className="text-[#115e59] dark:text-teal-400 mt-0.5 shrink-0" />
              <div>
                <strong>Otomatisasi Matriks Sehat:</strong> Saat tombol <em>Simpan Intervensi</em> ditekan, sistem secara otomatis merubah status isian survei sasaran menjadi <strong>SEHAT</strong> sesuai matriks indikator, memperbarui perhitungan IKS, dan mencatat log intervensi.
              </div>
            </div>

            {/* Riwayat Log Intervensi */}
            <div className="pt-2">
              <div className="flex items-center gap-2 mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Clock size={14} className="text-[#115e59]" />
                <span>Riwayat Log Intervensi &amp; Kunjungan ({logs.length})</span>
              </div>
              {logs.length === 0 ? (
                <div className="p-3.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                  Belum ada log intervensi tercatat untuk responden ini. Centang indikator sasaran di atas untuk menyimpan intervensi baru.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((log) => (
                    <div key={log.id} className="p-3 bg-white dark:bg-slate-900 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 size={13} className="text-emerald-500" />
                          {log.topic || 'Intervensi Edukasi'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {log.visited_at ? new Date(log.visited_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        <strong>Petugas:</strong> {log.actor_name || 'Petugas'}
                      </div>
                      {log.result_notes && (
                        <div className="text-slate-600 dark:text-slate-400">
                          <strong>Tindakan / Edukasi:</strong> {log.result_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
