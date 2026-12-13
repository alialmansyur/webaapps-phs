import { useEffect, useState, useMemo } from 'react'
import {
  Download,
  Eye,
  MapPinned,
  RefreshCcw,
  Plus,
  Edit2,
  Trash2,
  Home,
  Users,
  Activity,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Lock,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'react-toastify'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import { exportRowsToExcel } from '../../utils/exportExcel'
import { getHealthStatusMeta } from '../../services/operationalData'
import {
  fetchWilayahBinaan,
  createWilayahBinaan,
  updateWilayahBinaan,
  deleteWilayahBinaan,
} from '../../services/profile'
import { getAuthSession } from '../../services/auth'
import { fetchKaderOperationalOptions } from '../../services/kaderLookupsApi'
import { InfoBlock, SelectField, ToneBadge } from '../reports/reportComponents'

const defaultFilters = {
  districtId: '',
  villageId: '',
  search: '',
}

const wilayahSchema = z.object({
  village_id: z.string().min(1, 'Desa wajib dipilih'),
  rt: z.string().min(1, 'RT wajib diisi').max(10, 'Maksimal 10 karakter'),
  rw: z.string().min(1, 'RW wajib diisi').max(10, 'Maksimal 10 karakter'),
  notes: z.string().optional(),
})

async function fetchAllWilayahRows(filters) {
  const rows = []
  let currentPage = 1
  let totalPages = 1

  while (currentPage <= totalPages) {
    const response = await fetchWilayahBinaan({
      ...filters,
      page: currentPage,
      per_page: 100,
    })

    rows.push(...(response.data || []))
    totalPages = response.meta?.totalPages || 1
    currentPage += 1
  }

  return rows
}

export default function WilayahBinaan() {
  const { isLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formMode, setFormMode] = useState('add') // 'add' or 'edit' or 'detail'
  const [recordToDelete, setRecordToDelete] = useState(null)

  const session = getAuthSession()
  const kaderVillageId = session?.user?.scope?.village_id || ''
  const kaderVillageName = session?.user?.scope?.village_name || ''

  const [data, setData] = useState([])
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 })
  const [isFetching, setIsFetching] = useState(false)
  const [options, setOptions] = useState({ districts: [], villages: [] })
  const [formOptions, setFormOptions] = useState({ districts: [], villages: [] })
  const [isLoadingOptions, setIsLoadingOptions] = useState(false)

  useEffect(() => {
    const loadOptions = async () => {
      setIsLoadingOptions(true)
      try {
        const [filterOptions, modalOptions] = await Promise.all([
          fetchKaderOperationalOptions({ districtId: filters.districtId }),
          fetchKaderOperationalOptions(),
        ])
        setOptions(filterOptions)
        setFormOptions(modalOptions)
      } catch {
        toast.error('Gagal memuat opsi wilayah.')
      } finally {
        setIsLoadingOptions(false)
      }
    }

    loadOptions()
  }, [filters.districtId])

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(wilayahSchema),
    defaultValues: {
      village_id: kaderVillageId,
      rt: '',
      rw: '',
      notes: '',
    },
  })

  const loadData = async () => {
    setIsFetching(true)
    try {
      const res = await fetchWilayahBinaan({
        page,
        per_page: 10,
        search: filters.search,
        districtId: filters.districtId,
        villageId: filters.villageId,
      })
      setData(res.data || [])
      setMeta(res.meta || { page: 1, totalPages: 1, total: 0 })
    } catch (error) {
      toast.error(error.message || 'Gagal memuat data wilayah binaan')
    } finally {
      setIsFetching(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [page, filters])

  // Summary Metrics for Bento Grid HUD
  const summaryMetrics = useMemo(() => {
    const totalRegions = meta.total || data.length
    const totalHouseholds = data.reduce((acc, curr) => acc + (Number(curr.totalHouseholds) || 0), 0)
    const totalSurveyed = data.reduce((acc, curr) => acc + (Number(curr.surveyedHouseholds) || 0), 0)
    const totalPriorities = data.reduce((acc, curr) => acc + (Number(curr.priorityCount) || 0), 0)

    const avgCoverage =
      data.length > 0
        ? Math.round(data.reduce((acc, curr) => acc + (Number(curr.coveragePct) || 0), 0) / data.length)
        : 0

    const avgIks =
      data.length > 0
        ? (data.reduce((acc, curr) => acc + (Number(curr.avgIks) || 0), 0) / data.length).toFixed(2)
        : '0.00'

    return {
      totalRegions,
      totalHouseholds,
      totalSurveyed,
      avgCoverage,
      avgIks,
      totalPriorities,
    }
  }, [data, meta.total])

  const activeFilterCount =
    (filters.districtId ? 1 : 0) + (filters.villageId ? 1 : 0) + (filters.search ? 1 : 0)

  const handleFilterChange = (key, value) => {
    setFilters((current) => {
      const next = { ...current, [key]: value }
      if (key === 'districtId') {
        next.villageId = ''
      }
      return next
    })
    setPage(1)
  }

  const handleReset = () => {
    setFilters(defaultFilters)
    setPage(1)
  }

  const handleExport = async () => {
    try {
      const exportRows = await fetchAllWilayahRows(filters)
      exportRowsToExcel({
        filename: 'wilayah-binaan-kader',
        sheetName: 'Wilayah Binaan',
        columns: [
          'Wilayah',
          'Desa',
          'Kecamatan',
          'Total KK',
          'Sudah Disurvei',
          'Cakupan %',
          'IKS Rata-rata',
          'Prioritas Keluarga',
          'Status Kesehatan',
          'Catatan',
        ],
        rows: exportRows.map((row) => [
          `RT ${row.rt} / RW ${row.rw}`,
          row.villageName || '-',
          row.districtName || '-',
          row.totalHouseholds || 0,
          row.surveyedHouseholds || 0,
          `${row.coveragePct || 0}%`,
          parseFloat(row.avgIks || 0).toFixed(2),
          row.priorityCount || 0,
          getHealthStatusMeta(row.healthStatus).label,
          row.notes || '-',
        ]),
      })
      toast.success('Data wilayah berhasil diekspor ke Excel.')
    } catch {
      toast.error('Gagal export data wilayah binaan')
    }
  }

  const openAddModal = () => {
    setFormMode('add')
    const defaultVillage = kaderVillageId || (formOptions.villages[0]?.id || '')
    reset({
      village_id: defaultVillage,
      rt: '',
      rw: '',
      notes: '',
    })
    setIsFormOpen(true)
  }

  const openEditModal = (record) => {
    setFormMode('edit')
    setSelectedRecord(record)
    reset({
      village_id: record.villageId || kaderVillageId || '',
      rt: record.rt || '',
      rw: record.rw || '',
      notes: record.notes || '',
    })
    setIsFormOpen(true)
  }

  const onSubmit = async (formData) => {
    try {
      if (formMode === 'add') {
        await createWilayahBinaan(formData)
        toast.success('Wilayah binaan berhasil ditambahkan.')
      } else {
        await updateWilayahBinaan(selectedRecord.id, formData)
        toast.success('Wilayah binaan berhasil diperbarui.')
      }
      setIsFormOpen(false)
      loadData()
    } catch (error) {
      toast.error(error.message || 'Gagal menyimpan wilayah binaan')
    }
  }

  const handleDelete = async () => {
    if (!recordToDelete) return
    try {
      await deleteWilayahBinaan(recordToDelete.id)
      toast.success('Wilayah binaan berhasil dihapus.')
      setRecordToDelete(null)
      loadData()
    } catch (error) {
      toast.error(error.message || 'Gagal menghapus wilayah binaan')
    }
  }

  if (isLoading) {
    return (
      <AdminDataPageSkeleton
        title="Wilayah Binaan"
        description="Kelola RT/RW dampingan kader, pantau cakupan survei, dan prioritaskan intervensi keluarga."
        icon={<MapPinned size={22} />}
        tableColumnCount={7}
        filterFieldCount={3}
        statCount={4}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* =========================================================================
          BENTO HEADER & ACTION DOCK
          ========================================================================= */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center shrink-0 shadow-xs border border-teal-200/60 dark:border-teal-800/40">
            <MapPinned size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-black text-slate-800 dark:text-white">Wilayah Binaan</h2>
              {kaderVillageName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-[#115e59] dark:bg-teal-950/40 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                  <CheckCircle2 size={12} />
                  <span>{kaderVillageName}</span>
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Kelola RT/RW dampingan, pantau cakupan survei keluarga, dan petakan prioritas intervensi.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              handleReset()
              triggerSkeleton()
            }}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCcw size={16} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={data.length === 0}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <Download size={16} />
            <span>Export Wilayah</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="master-primary-btn px-4 py-3 text-sm font-semibold flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus size={16} />
            <span>Tambah Wilayah</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          BENTO GRID HUD SUMMARY METRICS
          ========================================================================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Wilayah Dampingan */}
        <div className="p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Area Dampingan</span>
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center">
              <MapPinned size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">
              {summaryMetrics.totalRegions}
              <span className="text-xs font-bold text-slate-400 ml-1.5">RT/RW</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
              {kaderVillageName || 'Wilayah kader aktif'}
            </p>
          </div>
        </div>

        {/* Card 2: Total KK Terpetakan */}
        <div className="p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total KK Terpetakan</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Home size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">
              {summaryMetrics.totalHouseholds}
              <span className="text-xs font-bold text-slate-400 ml-1.5">Keluarga</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summaryMetrics.totalSurveyed} KK sudah disurvei
            </p>
          </div>
        </div>

        {/* Card 3: Rata-rata Cakupan Survei */}
        <div className="p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Rerata Cakupan</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Activity size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
              {summaryMetrics.avgCoverage}%
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(100, summaryMetrics.avgCoverage)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 4: Keluarga Prioritas Intervensi */}
        <div className="p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Prioritas Perhatian</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
              {summaryMetrics.totalPriorities}
              <span className="text-xs font-bold text-slate-400 ml-1.5">Keluarga</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Rerata Skor IKS: <strong>{summaryMetrics.avgIks}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* =========================================================================
          FILTER & DATA TABLE
          ========================================================================= */}
      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari RT, RW, Desa, atau catatan wilayah..."
          onSearch={(value) => handleFilterChange('search', value)}
          leftSlot={
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeFilterCount ? `${activeFilterCount} filter aktif` : `${meta.total || data.length} area terdaftar`}
            </div>
          }
        >
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Filter Wilayah
          </button>
        </FilterBar>

        <FilterPanel
          isOpen={showFilters}
          onToggle={() => setShowFilters((value) => !value)}
          onReset={handleReset}
          description="Saring wilayah binaan berdasarkan kecamatan atau desa untuk memfokuskan pemantauan lapangan."
          columns={2}
        >
          <SelectField
            label="Kecamatan"
            value={filters.districtId}
            onChange={(value) => handleFilterChange('districtId', value)}
            options={[
              { value: '', label: 'Semua Kecamatan' },
              ...options.districts.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
          <SelectField
            label="Desa"
            value={filters.villageId}
            onChange={(value) => handleFilterChange('villageId', value)}
            options={[
              { value: '', label: 'Semua Desa' },
              ...options.villages.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </FilterPanel>

        <div className="p-4 sm:p-6">
          {/* DESKTOP TABLE VIEW */}
          <div className="hidden md:block">
            <DataTable
              headers={['Wilayah', 'Desa & Kecamatan', 'Cakupan Survei', 'IKS Rata-rata', 'Prioritas', 'Status', 'Aksi']}
              pagination={meta}
              onPageChange={setPage}
              emptyState={
                <div className="py-12 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center">
                    <MapPinned size={24} />
                  </div>
                  <h4 className="text-base font-bold text-slate-800 dark:text-white">Belum Ada Wilayah Binaan</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Daftarkan RT/RW yang menjadi tanggung jawab Anda untuk mulai memantau cakupan survei dan keluarga prioritas.
                  </p>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="mt-2 inline-flex items-center gap-2 master-primary-btn px-4 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Tambah Wilayah Pertama</span>
                  </button>
                </div>
              }
              isLoading={isFetching || isLoadingOptions}
            >
              {data.map((record) => {
                const healthMeta = getHealthStatusMeta(record.healthStatus)

                return (
                  <tr
                    key={record.id}
                    className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40"
                  >
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-800 dark:text-white">{`RT ${record.rt} / RW ${record.rw}`}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {record.totalHouseholds || 0} KK terpetakan
                      </div>
                      {record.notes && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-xs mt-1">
                          {record.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                      <div className="font-semibold text-slate-800 dark:text-white">{record.villageName}</div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">{record.districtName}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-white mb-1.5 w-32">
                        <span>{record.coveragePct}%</span>
                        <span className="text-[11px] font-normal text-slate-400">
                          {record.surveyedHouseholds}/{record.totalHouseholds}
                        </span>
                      </div>
                      <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all ${
                            record.coveragePct >= 80
                              ? 'bg-emerald-500'
                              : record.coveragePct >= 60
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${record.coveragePct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-800 dark:text-white">
                      {parseFloat(record.avgIks || 0).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {record.priorityCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                          <AlertTriangle size={14} />
                          <span>{record.priorityCount} KK</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">Nihil</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <ToneBadge tone={record.healthStatus === 'SEHAT' ? 'success' : 'danger'}>
                        {healthMeta.label}
                      </ToneBadge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <TableActionButton
                          icon={<Eye size={16} />}
                          label="Detail"
                          onClick={() => {
                            setSelectedRecord(record)
                            setFormMode('detail')
                          }}
                        />
                        <TableActionButton
                          icon={<Edit2 size={16} />}
                          label="Edit"
                          onClick={() => openEditModal(record)}
                        />
                        <TableActionButton
                          icon={<Trash2 size={16} className="text-rose-500" />}
                          label="Hapus"
                          onClick={() => setRecordToDelete(record)}
                          tone="danger"
                        />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </DataTable>
          </div>

          {/* MOBILE CARDS VIEW (BENTO LIST) */}
          <div className="block md:hidden space-y-3">
            {data.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-10 h-10 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] flex items-center justify-center">
                  <MapPinned size={20} />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-white">Belum Ada Wilayah Binaan</p>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="master-primary-btn px-4 py-2 text-xs font-semibold"
                >
                  Tambah Wilayah
                </button>
              </div>
            ) : (
              data.map((record) => {
                const healthMeta = getHealthStatusMeta(record.healthStatus)

                return (
                  <div
                    key={record.id}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-bold text-base text-slate-900 dark:text-white">
                          {`RT ${record.rt} / RW ${record.rw}`}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {record.villageName}, {record.districtName}
                        </div>
                      </div>
                      <ToneBadge tone={record.healthStatus === 'SEHAT' ? 'success' : 'danger'}>
                        {healthMeta.label}
                      </ToneBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                      <div>
                        <span className="text-slate-400">Cakupan:</span>
                        <div className="font-bold text-slate-800 dark:text-white">
                          {record.coveragePct}% ({record.surveyedHouseholds}/{record.totalHouseholds})
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400">IKS Rata-rata:</span>
                        <div className="font-bold text-slate-800 dark:text-white">
                          {parseFloat(record.avgIks || 0).toFixed(2)}
                        </div>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center">
                        <span className="text-slate-400">Keluarga Prioritas:</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {record.priorityCount || 0} Keluarga
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRecord(record)
                          setFormMode('detail')
                        }}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(record)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecordToDelete(record)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          MODAL DETAIL AREA
          ========================================================================= */}
      <Modal
        open={Boolean(selectedRecord) && formMode === 'detail'}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `Area RT ${selectedRecord.rt} / RW ${selectedRecord.rw}` : 'Detail Area'}
        description="Ringkasan cakupan survei, skor IKS, dan catatan lapangan area binaan."
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={() => {
                const rec = selectedRecord
                setSelectedRecord(null)
                openEditModal(rec)
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#115e59] dark:text-teal-300 hover:underline cursor-pointer"
            >
              <Edit2 size={14} />
              <span>Edit Area Ini</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedRecord(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        }
      >
        {selectedRecord && formMode === 'detail' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <InfoBlock label="Wilayah" value={`RT ${selectedRecord.rt} / RW ${selectedRecord.rw}`} />
              <InfoBlock label="Desa & Kecamatan" value={`${selectedRecord.villageName}, ${selectedRecord.districtName}`} />
              <InfoBlock label="Total KK Terpetakan" value={`${selectedRecord.totalHouseholds} KK`} />
              <InfoBlock label="KK Sudah Disurvei" value={`${selectedRecord.surveyedHouseholds} KK`} />
              <InfoBlock
                label="Cakupan Survei"
                value={`${selectedRecord.coveragePct}%`}
                tone={selectedRecord.coveragePct >= 80 ? 'success' : selectedRecord.coveragePct >= 60 ? 'warning' : 'danger'}
              />
              <InfoBlock
                label="IKS Rata-rata"
                value={parseFloat(selectedRecord.avgIks || 0).toFixed(2)}
                tone={selectedRecord.avgIks >= 0.8 ? 'success' : selectedRecord.avgIks >= 0.5 ? 'warning' : 'danger'}
              />
              <InfoBlock
                label="Keluarga Prioritas"
                value={`${selectedRecord.priorityCount || 0} Keluarga (IKS < 1)`}
                tone={selectedRecord.priorityCount > 0 ? 'warning' : 'success'}
              />
              <InfoBlock
                label="Status Wilayah"
                value={getHealthStatusMeta(selectedRecord.healthStatus).label}
                tone={selectedRecord.healthStatus === 'SEHAT' ? 'success' : 'danger'}
              />
            </div>

            {selectedRecord.notes && (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <span className="font-bold block text-slate-400 uppercase tracking-wider mb-1">Catatan Khusus:</span>
                {selectedRecord.notes}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* =========================================================================
          MODAL ADD / EDIT WILAYAH BINAAN
          ========================================================================= */}
      <Modal
        open={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={formMode === 'add' ? 'Tambah Wilayah Binaan' : 'Edit Wilayah Binaan'}
        description={
          formMode === 'add'
            ? 'Daftarkan RT/RW baru yang menjadi wilayah kerja dampingan Anda.'
            : 'Perbarui nomor RT/RW atau catatan area binaan.'
        }
      >
        <form autoComplete="off" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Desa Input: If Kader has assigned village, show locked pill; otherwise dropdown */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Desa Penugasan <span className="text-rose-500">*</span>
            </label>
            {kaderVillageId && formMode === 'add' ? (
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                <div className="flex items-center gap-2.5">
                  <Lock size={16} className="text-teal-600 dark:text-teal-400" />
                  <div>
                    <div className="text-sm font-bold text-slate-800 dark:text-white">
                      {kaderVillageName || 'Desa Binaan'}
                    </div>
                    <div className="text-[11px] text-slate-400">Wilayah kerja resmi kader aktif</div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#115e59] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1 rounded-xl">
                  Terverifikasi
                </span>
                <input type="hidden" {...register('village_id')} />
              </div>
            ) : (
              <div>
                <select
                  {...register('village_id')}
                  className="w-full rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-colors focus:border-[#115e59] focus:ring-1 focus:ring-[#115e59] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                >
                  <option value="">Pilih Desa...</option>
                  {formOptions.villages.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {errors.village_id && <p className="mt-1 text-xs text-rose-500">{errors.village_id.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Nomor RT <span className="text-rose-500">*</span>
              </label>
              <input
                autoComplete="off"
                {...register('rt')}
                type="text"
                placeholder="Contoh: 01"
                className="w-full rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-colors focus:border-[#115e59] focus:ring-1 focus:ring-[#115e59] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
              />
              {errors.rt && <p className="mt-1 text-xs text-rose-500">{errors.rt.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Nomor RW <span className="text-rose-500">*</span>
              </label>
              <input
                autoComplete="off"
                {...register('rw')}
                type="text"
                placeholder="Contoh: 05"
                className="w-full rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-colors focus:border-[#115e59] focus:ring-1 focus:ring-[#115e59] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
              />
              {errors.rw && <p className="mt-1 text-xs text-rose-500">{errors.rw.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Catatan Lapangan (Opsional)
            </label>
            <textarea
              {...register('notes')}
              rows={3}
              placeholder="Contoh: Posyandu Dahlia, mencakup perumahan blok A s/d C..."
              className="w-full rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800 outline-none transition-colors focus:border-[#115e59] focus:ring-1 focus:ring-[#115e59] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="master-primary-btn px-5 py-2.5 text-sm font-semibold cursor-pointer shadow-xs"
            >
              {isSubmitting ? 'Menyimpan...' : formMode === 'add' ? 'Simpan Wilayah' : 'Perbarui Wilayah'}
            </button>
          </div>
        </form>
      </Modal>

      {/* =========================================================================
          MODAL HAPUS WILAYAH BINAAN
          ========================================================================= */}
      <Modal
        open={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        title="Hapus Wilayah Binaan?"
        description="Data wilayah binaan ini akan dihapus dari daftar penugasan Anda. Data survei keluarga yang sudah tersimpan di database tidak akan terhapus."
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRecordToDelete(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer"
            >
              <Trash2 size={16} />
              <span>Ya, Hapus Area Ini</span>
            </button>
          </div>
        }
      >
        <div className="flex items-start gap-3.5 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {recordToDelete ? `RT ${recordToDelete.rt} / RW ${recordToDelete.rw} (${recordToDelete.villageName})` : ''}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tindakan ini menghapus pemetaan RT/RW ini dari profil kerja Anda.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
