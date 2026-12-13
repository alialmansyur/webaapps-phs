import { useEffect, useState, useCallback } from 'react'
import { Calculator, Eye, Plus, RefreshCcw, Trash2, CheckCircle2 } from 'lucide-react'
import { StatCard } from '../../components/ui/StatCard'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import {
  fetchScoringConfigs,
  fetchScoringConfigDetail,
  createScoringConfig,
  updateScoringConfig,
  deleteScoringConfig,
} from '../../services/api/adminScoringApi'
import { InfoBlock } from '../reports/reportComponents'
import { toast } from 'react-toastify'

const FORMULA_LABELS = {
  UNWEIGHTED_RATIO: 'Rasio Standar (Unweighted Ratio)',
  WEIGHTED_SCORE: 'Skor Berbobot (Weighted Score)',
  ALL_OR_NOTHING: 'Semua atau Tidak Sama Sekali (All-or-Nothing)',
}

export default function MasterScoring() {
  const { isLoading: isSkeletonLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [search, setSearch] = useState('')
  const [formulaTypeFilter, setFormulaTypeFilter] = useState('')
  const [page, setPage] = useState(1)
  
  const [data, setData] = useState([])
  const [meta, setMeta] = useState({ page: 1, perPage: 10, total: 0, totalPages: 1 })
  const [stats, setStats] = useState({ total: 0, active: null, formula_types: {} })
  const [isFetching, setIsFetching] = useState(false)

  // Detail Modal State
  const [selectedConfig, setSelectedConfig] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Form Modal State
  const [showFormModal, setShowFormModal] = useState(false)
  const [formData, setFormData] = useState({
    period_id: 1,
    name: '',
    formula_type: 'UNWEIGHTED_RATIO',
    description: '',
    is_active: false,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setIsFetching(true)
    try {
      const response = await fetchScoringConfigs({
        page,
        perPage: 10,
        search,
        formulaType: formulaTypeFilter || undefined,
      })
      setData(response.data || [])
      setMeta({
        page: response.meta?.current_page || 1,
        perPage: response.meta?.per_page || 10,
        total: response.meta?.total || 0,
        totalPages: response.meta?.last_page || 1,
      })
      if (response.stats) {
        setStats(response.stats)
      }
    } catch (error) {
      toast.error('Gagal memuat konfigurasi scoring.')
    } finally {
      setIsFetching(false)
    }
  }, [page, search, formulaTypeFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleReset = () => {
    setSearch('')
    setFormulaTypeFilter('')
    setPage(1)
  }

  const handleOpenDetail = async (record) => {
    setDetailLoading(true)
    try {
      const detail = await fetchScoringConfigDetail(record.id)
      setSelectedConfig(detail)
    } catch (error) {
      toast.error('Gagal memuat rincian konfigurasi.')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleToggleActive = async (record) => {
    try {
      await updateScoringConfig(record.id, {
        is_active: !record.is_active,
      })
      toast.success(`Konfigurasi "${record.name}" berhasil ${!record.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`)
      loadData()
    } catch (error) {
      toast.error(error.message || 'Gagal mengubah status aktif.')
    }
  }

  const handleDelete = async (record) => {
    if (!window.confirm(`Yakin ingin menghapus konfigurasi "${record.name}"?`)) return

    try {
      await deleteScoringConfig(record.id)
      toast.success('Konfigurasi scoring berhasil dihapus.')
      loadData()
    } catch (error) {
      toast.error(error.message || 'Gagal menghapus konfigurasi.')
    }
  }

  const handleSaveConfig = async (e) => {
    e.preventDefault()
    if (!formData.name) {
      toast.error('Nama konfigurasi wajib diisi.')
      return
    }

    setIsSubmitting(true)
    try {
      await createScoringConfig(formData)
      toast.success('Konfigurasi scoring berhasil dibuat.')
      setShowFormModal(false)
      setFormData({
        period_id: 1,
        name: '',
        formula_type: 'UNWEIGHTED_RATIO',
        description: '',
        is_active: false,
      })
      loadData()
    } catch (error) {
      toast.error(error.message || 'Gagal menyimpan konfigurasi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSkeletonLoading) {
    return (
      <AdminDataPageSkeleton
        title="Algoritma Skoring"
        description="Master formula scoring, aturan not applicable, dan versioning logika IKS."
        icon={<Calculator size={22} />}
        filterFieldCount={2}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="master-primary-icon p-3">
            <Calculator size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Algoritma Skoring & Matriks IKS</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Konfigurasi formula perhitungan IKS, aturan passing indikator dan bobot penilaian
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              handleReset()
              triggerSkeleton()
            }}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowFormModal(true)}
            className="master-primary-btn px-4 py-3 text-sm font-semibold transition-colors"
          >
            <Plus size={16} />
            Konfigurasi
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <StatCard title="Total Konfigurasi" value={String(stats.total || 0)} subtitle="Formula scoring terdaftar" color="blue" icon={<Calculator size={22} />} />
        <StatCard title="Konfigurasi Aktif" value={stats.active ? '1' : '0'} subtitle={stats.active ? `${stats.active.name} (${stats.active.period})` : 'Belum ada konfigurasi aktif'} color="emerald" icon={<Calculator size={22} />} />
        <StatCard title="Indikator Terbobot" value={String(stats.active?.indicators?.length || 6)} subtitle={stats.active?.formula_type ? `Formula: ${FORMULA_LABELS[stats.active.formula_type] || stats.active.formula_type}` : 'Standar PHS aktif'} color="amber" icon={<Calculator size={22} />} />
        <StatCard title="Varian Formula" value={String(Object.keys(stats.formula_types || {}).length)} subtitle="Unweighted / Weighted" color="teal" icon={<Calculator size={22} />} />
      </div>

      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari nama konfigurasi, deskripsi, atau formula..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
        >
          <select
            value={formulaTypeFilter}
            onChange={(e) => {
              setFormulaTypeFilter(e.target.value)
              setPage(1)
            }}
            className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#115e59]/50 dark:text-white"
          >
            <option value="">Semua Formula</option>
            <option value="UNWEIGHTED_RATIO">Unweighted Ratio</option>
            <option value="WEIGHTED_SCORE">Weighted Score</option>
            <option value="ALL_OR_NOTHING">All or Nothing</option>
          </select>
        </FilterBar>

        <div className="p-6">
          <DataTable
            headers={['Nama Konfigurasi', 'Periode', 'Formula Scoring', 'Jml Aturan', 'Jml Tier', 'Status', 'Aksi']}
            pagination={meta}
            onPageChange={setPage}
            emptyState="Tidak ada konfigurasi scoring yang cocok dengan filter."
            isLoading={isFetching}
          >
            {data.map((record) => (
              <tr key={record.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-800 dark:text-white">{record.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{record.description || '-'}</div>
                </td>
                <td className="px-6 py-4 text-sm font-medium text-slate-700 dark:text-slate-300">
                  {record.period?.year || '-'}
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                  <span className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {FORMULA_LABELS[record.formula_type] || record.formula_type}
                  </span>
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300 font-semibold">
                  {record.rules_count ?? record.rules?.length ?? 0} indikator
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300 font-semibold">
                  {record.tiers_count ?? record.tiers?.length ?? 0} tier
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex rounded-xl px-3 py-1.5 text-xs font-bold ${record.is_active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border border-emerald-200/50' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200'}`}>
                    {record.is_active ? 'Aktif Digunakan' : 'Nonaktif'}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <TableActionButton icon={<Eye size={16} />} label="Rincian" onClick={() => handleOpenDetail(record)} />
                    <TableActionButton
                      icon={<CheckCircle2 size={16} />}
                      label={record.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      onClick={() => handleToggleActive(record)}
                      tone={record.is_active ? 'neutral' : 'primary'}
                    />
                    {!record.is_active && (
                      <TableActionButton icon={<Trash2 size={16} />} label="Hapus" onClick={() => handleDelete(record)} tone="danger" />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        </div>
      </div>

      {/* Detail Modal */}
      <Modal
        open={Boolean(selectedConfig)}
        onClose={() => setSelectedConfig(null)}
        title={selectedConfig ? `Rincian: ${selectedConfig.name}` : 'Rincian'}
        description="Daftar aturan penilaian indikator dan batas ambang klasifikasi (tiering) IKS."
        size="lg"
        footer={(
          <button
            type="button"
            onClick={() => setSelectedConfig(null)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Tutup
          </button>
        )}
      >
        {selectedConfig ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InfoBlock label="Nama Konfigurasi" value={selectedConfig.name} />
              <InfoBlock label="Periode Instrumen" value={selectedConfig.period?.year || '-'} />
              <InfoBlock label="Formula Perhitungan" value={FORMULA_LABELS[selectedConfig.formula_type] || selectedConfig.formula_type} />
              <InfoBlock label="Status" value={selectedConfig.is_active ? 'Aktif Digunakan' : 'Nonaktif'} />
              <div className="md:col-span-2">
                <InfoBlock label="Deskripsi" value={selectedConfig.description || '-'} />
              </div>
            </div>

            {/* Rules Section */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span>Aturan Penilaian Indikator ({selectedConfig.rules?.length || 0})</span>
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-3">Indikator</th>
                      <th className="p-3">Pertanyaan</th>
                      <th className="p-3">Jawaban Sehat</th>
                      <th className="p-3">Bobot</th>
                      <th className="p-3">Usia Sasaran</th>
                      <th className="p-3">Gender</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedConfig.rules && selectedConfig.rules.length > 0 ? (
                      selectedConfig.rules.map((rule) => (
                        <tr key={rule.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                          <td className="p-3 font-semibold text-slate-800 dark:text-white">{rule.indicator?.name || `Indikator ${rule.indicator_id}`}</td>
                          <td className="p-3 font-mono text-slate-600 dark:text-slate-300">{rule.question?.code || '-'}</td>
                          <td className="p-3">
                            <span className="inline-flex rounded bg-emerald-50 text-emerald-700 px-2 py-0.5 font-mono font-bold">
                              {Array.isArray(rule.passing_values) ? rule.passing_values.join(', ') : rule.passing_values}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-700 dark:text-slate-300">{rule.weight}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-300">
                            {rule.target_min_age} - {rule.target_max_age ? `${rule.target_max_age} thn` : '∞'}
                          </td>
                          <td className="p-3 text-slate-600 dark:text-slate-300 font-medium">{rule.target_gender || 'ALL'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="p-4 text-center text-slate-400">Belum ada aturan indikator terhubung.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tiers Section */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Ambang Batas Klasifikasi (Tiers)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {selectedConfig.tiers && selectedConfig.tiers.length > 0 ? (
                  selectedConfig.tiers.map((tier) => (
                    <div
                      key={tier.id}
                      className="rounded-xl border p-3 flex flex-col justify-between"
                      style={{ borderColor: tier.color_hex || '#cbd5e1' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-800 dark:text-white">{tier.tier_label}</span>
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: tier.color_hex || '#10b981' }}
                        />
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-2">
                        Skor: {tier.min_score} - {tier.max_score}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-3 text-center text-sm text-slate-400 py-3">Belum ada tiering terdaftar.</div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Add Config Modal */}
      <Modal
        open={showFormModal}
        onClose={() => setShowFormModal(false)}
        title="Tambah Konfigurasi Scoring"
        description="Buat konfigurasi formula IKS baru untuk periode aktif."
        footer={(
          <>
            <button
              type="button"
              onClick={() => setShowFormModal(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              disabled={isSubmitting}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveConfig}
              className="master-primary-btn px-4 py-2.5 text-sm font-medium"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Konfigurasi'}
            </button>
          </>
        )}
      >
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Nama Konfigurasi</span>
            <input
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Contoh: IKS Kemenkes Standar 2026"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#115e59]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Formula Scoring</span>
            <select
              value={formData.formula_type}
              onChange={(e) => setFormData({ ...formData, formula_type: e.target.value })}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#115e59]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="UNWEIGHTED_RATIO">Rasio Standar (Unweighted Ratio)</option>
              <option value="WEIGHTED_SCORE">Skor Berbobot (Weighted Score)</option>
              <option value="ALL_OR_NOTHING">All or Nothing</option>
            </select>
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Deskripsi</span>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Keterangan kebijakan atau acuan teknis formula ini..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#115e59]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </label>

          <label className="flex items-center gap-2 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="rounded border-slate-300 text-[#115e59] focus:ring-[#115e59] w-4 h-4 cursor-pointer"
            />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Jadikan Konfigurasi Aktif Sekarang
            </span>
          </label>
        </form>
      </Modal>
    </div>
  )
}
