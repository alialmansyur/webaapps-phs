import { useMemo, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardPenLine,
  Download,
  Eye,
  RefreshCcw,
  Trash2,
  UploadCloud,
  Plus,
  ArrowRight,
  HardDriveDownload,
  AlertTriangle,
} from 'lucide-react'
import { toast } from 'react-toastify'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import { exportRowsToExcel } from '../../utils/exportExcel'
import {
  getKaderDrafts,
  deleteSurveyDraft,
} from '../../services/surveyDraftService'
import { InfoBlock, SelectField, ToneBadge } from '../reports/reportComponents'

const draftStatusMeta = {
  DRAFT: { label: 'Draft Aktif', tone: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' },
  READY_SUBMIT: { label: 'Siap Kirim', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
}

function formatDateTime(value) {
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
    return String(value)
  }
}

export default function DraftSurveys() {
  const navigate = useNavigate()
  const { isLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [deleteRecord, setDeleteRecord] = useState(null)
  const [rawDrafts, setRawDrafts] = useState([])

  const loadDrafts = () => {
    const list = getKaderDrafts()
    setRawDrafts(list)
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  // Transform local storage drafts into standard table records
  const allRecords = useMemo(() => {
    return rawDrafts.map((draft) => {
      const resp = draft.respondent || {}
      const responsesCount = draft.responses ? Object.keys(draft.responses).length : 0
      const isComplete = draft.completionPercent >= 100 || (draft.step === 2 && draft.totalQuestions > 0 && draft.answeredCount >= draft.totalQuestions)
      const draftStatus = isComplete ? 'READY_SUBMIT' : 'DRAFT'

      let address = resp.alamat || ''
      const rtRwParts = []
      if (resp.rt) rtRwParts.push(`RT ${resp.rt}`)
      if (resp.rw) rtRwParts.push(`RW ${resp.rw}`)
      if (rtRwParts.length > 0) {
        address = address ? `${address} (${rtRwParts.join(', ')})` : rtRwParts.join(', ')
      }

      return {
        id: draft.id,
        raw: draft,
        householdHead: resp.nama || '(Responden Belum Dinamai)',
        householdNo: resp.nik ? `NIK: ${resp.nik}` : (resp.no_kk ? `No. KK: ${resp.no_kk}` : 'ID: -'),
        nik: resp.nik || '-',
        no_kk: resp.no_kk || '-',
        address: address || '-',
        age: resp.umur ? `${resp.umur} Tahun` : '-',
        gender: resp.gender === 'P' ? 'Perempuan' : 'Laki-laki',
        surveyStep: draft.surveyStep || (draft.step === 2 ? 'Tahap 2: Kuesioner' : 'Tahap 1: Identitas'),
        completionPercent: draft.completionPercent ?? (responsesCount > 0 ? 50 : 10),
        draftStatus,
        lastUpdatedAt: draft.updatedAt || draft.createdAt || new Date().toISOString(),
        responsesCount,
        answeredCount: draft.answeredCount ?? responsesCount,
        totalQuestions: draft.totalQuestions ?? 0,
      }
    })
  }, [rawDrafts])

  // Filter and search
  const filteredRecords = useMemo(() => {
    return allRecords.filter((rec) => {
      if (statusFilter && rec.draftStatus !== statusFilter) {
        return false
      }
      if (search) {
        const query = search.toLowerCase()
        const matchName = rec.householdHead.toLowerCase().includes(query)
        const matchNo = rec.householdNo.toLowerCase().includes(query)
        const matchAddr = rec.address.toLowerCase().includes(query)
        const matchStep = rec.surveyStep.toLowerCase().includes(query)
        if (!matchName && !matchNo && !matchAddr && !matchStep) {
          return false
        }
      }
      return true
    })
  }, [allRecords, statusFilter, search])

  // Pagination (5 items per page)
  const perPage = 5
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / perPage))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * perPage
    return filteredRecords.slice(start, start + perPage)
  }, [filteredRecords, page])

  const meta = {
    currentPage: page,
    lastPage: totalPages,
    total: filteredRecords.length,
    perPage,
  }

  const activeFilterCount = (statusFilter ? 1 : 0) + (search ? 1 : 0)

  const handleReset = () => {
    setSearch('')
    setStatusFilter('')
    setPage(1)
  }

  const handleExport = () => {
    exportRowsToExcel({
      filename: 'draft-survei-kader-lokal',
      sheetName: 'Draft Lokal',
      columns: ['ID Draft', 'Nomor Identitas', 'Nama Responden', 'Alamat', 'Tahap', 'Progress', 'Status Draft', 'Penyimpanan', 'Update Terakhir'],
      rows: filteredRecords.map((row) => [
        row.id,
        row.householdNo,
        row.householdHead,
        row.address,
        row.surveyStep,
        `${row.completionPercent}%`,
        draftStatusMeta[row.draftStatus]?.label || row.draftStatus,
        'Offline / Browser Lokal',
        formatDateTime(row.lastUpdatedAt),
      ]),
    })
  }

  const handleConfirmDelete = () => {
    if (deleteRecord) {
      deleteSurveyDraft(deleteRecord.id)
      loadDrafts()
      setDeleteRecord(null)
      toast.success('Draft berhasil dihapus.')
    }
  }

  const handleResumeDraft = (record) => {
    navigate(`/kader/surveys/new?draft_id=${record.id}`)
  }

  if (isLoading) {
    return (
      <AdminDataPageSkeleton
        title="Draft Survei"
        description="Kelola draft survei tersimpan secara lokal di perangkat ini."
        icon={<ClipboardPenLine size={22} />}
        tableColumnCount={7}
        filterFieldCount={1}
        statCount={0}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* HEADER BANNER */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-start gap-3">
          <div className="master-primary-icon p-3">
            <ClipboardPenLine size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Draft Survei (Offline Lokal)</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Lanjutkan pengisian kapan saja dan kirim ketika data lengkap.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadDrafts()
              triggerSkeleton()
            }}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
          >
            <Download size={16} />
            Export
          </button>
          <button
            type="button"
            onClick={() => navigate('/kader/surveys/new')}
            className="master-primary-btn px-4 py-3 text-sm font-semibold"
          >
            <Plus size={16} />
            Buat Survei
          </button>
        </div>
      </div>

      {/* FILTER & DATA TABLE */}
      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari NIK, KK, Nama Responden, atau alamat..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          leftSlot={
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeFilterCount ? `${activeFilterCount} filter aktif` : `${allRecords.length} draft tersimpan`}
            </div>
          }
        >
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Filter Status
          </button>
        </FilterBar>

        <FilterPanel
          isOpen={showFilters}
          onToggle={() => setShowFilters((value) => !value)}
          onReset={handleReset}
          description="Saring draft berdasarkan status kelengkapan data sebelum diunggah ke server."
        >
          <SelectField
            label="Status Draft"
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value)
              setPage(1)
            }}
            options={[
              { value: '', label: 'Semua Status Draft' },
              { value: 'DRAFT', label: 'Draft Aktif (Belum Selesai)' },
              { value: 'READY_SUBMIT', label: 'Siap Kirim (Lengkap)' },
            ]}
          />
        </FilterPanel>

        <div className="p-6">
          <DataTable
            headers={['Update Terakhir', 'Responden', 'Tahap Pengisian', 'Progress', 'Penyimpanan', 'Status', 'Aksi']}
            pagination={meta}
            onPageChange={setPage}
            emptyState={
              <div className="py-12 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center">
                  <HardDriveDownload size={24} />
                </div>
                <h4 className="text-base font-bold text-slate-800 dark:text-white">Belum Ada Draft Tersimpan</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Saat Anda mengisi formulir survei baru dan menekan tombol <strong>Simpan Draft</strong>, data sementara akan aman tersimpan di sini.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/kader/surveys/new')}
                  className="mt-2 inline-flex items-center gap-2 master-primary-btn px-4 py-2.5 text-xs font-semibold"
                >
                  <Plus size={14} />
                  Mulai Survei Baru
                </button>
              </div>
            }
          >
            {paginatedData.map((record) => {
              const draftMeta = draftStatusMeta[record.draftStatus] || draftStatusMeta.DRAFT

              return (
                <tr key={record.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40">
                  <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatDateTime(record.lastUpdatedAt)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-800 dark:text-white">{record.householdHead}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{record.householdNo}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{record.address}</div>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                    <div className="font-medium text-slate-800 dark:text-white">{record.surveyStep}</div>
                    <div className="text-xs text-slate-400">
                      {record.answeredCount > 0 ? `${record.answeredCount} jawaban tersimpan` : 'Identitas dicatat'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm font-semibold text-slate-800 dark:text-white">{record.completionPercent}%</div>
                    <div className="mt-1.5 h-2 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full transition-all ${
                          record.completionPercent >= 100 ? 'bg-emerald-500' : 'bg-[#115e59]'
                        }`}
                        style={{ width: `${record.completionPercent}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold bg-teal-50 text-[#115e59] dark:bg-teal-500/10 dark:text-teal-300">
                      <HardDriveDownload size={12} />
                      Browser Lokal
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex rounded-xl px-3 py-1.5 text-xs font-bold ${draftMeta.tone}`}>
                      {draftMeta.label}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <TableActionButton
                        icon={<Eye size={16} />}
                        label="Detail"
                        onClick={() => setSelectedRecord(record)}
                      />
                      <TableActionButton
                        icon={<UploadCloud size={16} />}
                        label="Lanjutkan"
                        onClick={() => handleResumeDraft(record)}
                        tone="primary"
                      />
                      <TableActionButton
                        icon={<Trash2 size={16} />}
                        label="Hapus"
                        onClick={() => setDeleteRecord(record)}
                        tone="danger"
                      />
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        </div>
      </div>

      {/* MODAL DETAIL DRAFT */}
      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `Draft: ${selectedRecord.householdHead}` : 'Detail Draft'}
        description="Informasi isian draft yang tersimpan sementara di perangkat ini."
        footer={(
          <>
            <button
              type="button"
              onClick={() => setSelectedRecord(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Tutup
            </button>
            {selectedRecord && (
              <button
                type="button"
                onClick={() => {
                  const targetId = selectedRecord.id
                  setSelectedRecord(null)
                  navigate(`/kader/surveys/new?draft_id=${targetId}`)
                }}
                className="master-primary-btn px-4 py-2.5 text-sm font-medium flex items-center gap-2"
              >
                <span>Lanjutkan Draft</span>
                <ArrowRight size={16} />
              </button>
            )}
          </>
        )}
      >
        {selectedRecord ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <InfoBlock label="Nama Responden" value={selectedRecord.householdHead} />
              <InfoBlock label="NIK" value={selectedRecord.nik} />
              <InfoBlock label="No. KK" value={selectedRecord.no_kk} />
              <InfoBlock label="Usia & Gender" value={`${selectedRecord.age} (${selectedRecord.gender})`} />
              <InfoBlock label="Alamat Domisili" value={selectedRecord.address} />
              <InfoBlock label="Tahap Pengisian" value={selectedRecord.surveyStep} />
              <InfoBlock
                label="Progress Survei"
                value={`${selectedRecord.completionPercent}%`}
                tone={selectedRecord.completionPercent >= 100 ? 'success' : 'warning'}
              />
              <InfoBlock
                label="Jawaban Tersimpan"
                value={`${selectedRecord.answeredCount} dari ${selectedRecord.totalQuestions || '-'} pertanyaan`}
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs text-slate-500 dark:text-slate-400">
              <p>
                Draft ini diperbarui pada <strong>{formatDateTime(selectedRecord.lastUpdatedAt)}</strong>. Data akan tetap tersimpan hingga Anda menyelesaikan survei atau menghapusnya secara manual.
              </p>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* MODAL HAPUS DRAFT */}
      <Modal
        open={Boolean(deleteRecord)}
        onClose={() => setDeleteRecord(null)}
        size="sm"
        title="Hapus Draft Survei?"
        description="Data yang belum dikirim ke server akan hilang dari penyimpanan lokal perangkat ini."
        footer={(
          <>
            <button
              type="button"
              onClick={() => setDeleteRecord(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-700"
            >
              <Trash2 size={16} />
              Ya, Hapus Draft
            </button>
          </>
        )}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            Apakah Anda yakin ingin menghapus draft atas nama{' '}
            <strong className="text-slate-800 dark:text-white">{deleteRecord?.householdHead}</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
        </div>
      </Modal>
    </div>
  )
}
