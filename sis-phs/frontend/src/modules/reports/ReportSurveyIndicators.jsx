import { useEffect, useMemo, useState } from 'react'
import { Activity, Download, Eye, RefreshCcw } from 'lucide-react'
import { StatCard } from '../../components/ui/StatCard'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import { exportRowsToExcel } from '../../utils/exportExcel'
import { ExportOfficialPhsButton } from './ExportOfficialPhsButton'
import {
  fetchSurveyIndicatorOptions,
  fetchSurveyIndicatorRecords,
  fetchSurveyIndicatorStats,
} from '../../services/adminReportsData'
import {
  ApexChart,
  buildChartOptions,
  ChartCard,
  InfoBlock,
  SelectField,
  ToneBadge,
} from './reportComponents'

const defaultFilters = {
  year: '2026',
  periodId: '',
  districtId: '',
  puskesmasId: '',
  villageId: '',
}

function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(value || 0)
}

export default function ReportSurveyIndicators() {
  const { isLoading: isSkeletonLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)

  const [options, setOptions] = useState({
    years: [],
    periods: [],
    districts: [],
    puskesmas: [],
    villages: [],
    indicators: [],
    targetValue: 19,
  })
  const [data, setData] = useState([])
  const [meta, setMeta] = useState(null)
  const [stats, setStats] = useState({
    indicators: 0,
    respondents: 0,
    avgHealthy: 0,
    lowestIndicator: '-',
    targetValue: 19,
    chartData: [],
  })

  const [appliedFilters, setAppliedFilters] = useState(filters)
  const appliedFiltersJson = JSON.stringify(appliedFilters)

  useEffect(() => {
    fetchSurveyIndicatorOptions({
      districtId: filters.districtId,
      puskesmasId: filters.puskesmasId,
    })
      .then((res) => {
        if (res) setOptions(res)
      })
      .catch(console.error)
  }, [filters.districtId, filters.puskesmasId])

  useEffect(() => {
    setIsLoading(true)
    const activeFilters = JSON.parse(appliedFiltersJson)

    Promise.all([
      fetchSurveyIndicatorRecords({ page, perPage: 10, search, ...activeFilters }),
      fetchSurveyIndicatorStats({ search, ...activeFilters }),
    ])
      .then(([recordsRes, statsRes]) => {
        if (recordsRes) {
          setData(recordsRes.data || [])
          setMeta(recordsRes.meta || null)
        }
        if (statsRes) {
          setStats(statsRes)
        }
      })
      .catch(console.error)
      .finally(() => setIsLoading(false))
  }, [page, search, appliedFiltersJson])

  const chart = useMemo(() => {
    const chartItems = stats.chartData || []
    return {
      series: [
        {
          name: '% Sehat',
          data: chartItems.map((item) => item.healthyPct),
        },
      ],
      options: buildChartOptions({
        chartType: 'bar',
        categories: chartItems.map((item) => item.indicator),
        colors: ['#10b981'],
        showLegend: false,
        horizontal: true,
        tooltipFormatter: (value) => `${value}%`,
      }),
    }
  }, [stats.chartData])

  const activeFilterCount = Object.values(appliedFilters).filter(Boolean).length + (search ? 1 : 0)

  const handleFilterChange = (key, value) => {
    setFilters((current) => {
      const next = { ...current, [key]: value }
      if (key === 'districtId') {
        next.puskesmasId = ''
        next.villageId = ''
      }
      if (key === 'puskesmasId') {
        next.villageId = ''
      }
      return next
    })
  }

  const handleReset = () => {
    setSearch('')
    setFilters(defaultFilters)
    setAppliedFilters(defaultFilters)
    setPage(1)
  }

  const handleApply = () => {
    setAppliedFilters(filters)
    setPage(1)
  }

  const handleExport = async () => {
    try {
      const res = await fetchSurveyIndicatorRecords({ page: 1, perPage: 999, search, ...appliedFilters })
      const exportRows = res?.data || []
      exportRowsToExcel({
        filename: 'laporan-capaian-indikator-survey',
        sheetName: 'Indikator Survey',
        columns: ['Indikator', 'Usia Sasaran', 'ART Sasaran', 'Memenuhi (Sehat)', 'Perlu Pembinaan', '% Capaian', 'Target', 'Status'],
        rows: exportRows.map((row) => [
          row.name,
          row.targetAge,
          row.targetRespondents,
          row.healthyCount,
          row.unhealthyCount,
          `${row.healthyPct}%`,
          `${row.targetValue}%`,
          row.statusLabel,
        ]),
      })
    } catch (err) {
      console.error(err)
    }
  }

  if (isSkeletonLoading) {
    return (
      <AdminDataPageSkeleton
        title="Capaian Indikator Survey"
        description="Analisis capaian indikator survei terpadu untuk mendeteksi area masalah dan prioritas pembinaan."
        icon={<Activity size={22} />}
        tableColumnCount={8}
        filterFieldCount={4}
        chartCount={1}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-start gap-3">
          <div className="master-primary-icon p-3">
            <Activity size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Capaian Indikator Survey</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Hasil survei per indikator untuk mendeteksi sasaran pembinaan kesehatan prioritas.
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
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
          <ExportOfficialPhsButton initialFilters={appliedFilters} />
          <button type="button" onClick={handleExport} className="master-primary-btn px-4 py-3 text-sm font-semibold">
            <Download size={16} />
            Export Rekap
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Indikator Terpadu"
          value={formatNumber(stats.indicators)}
          subtitle="Total indikator terdaftar"
          color="blue"
          icon={<Activity size={22} />}
        />
        <StatCard
          title="Total Sasaran ART"
          value={formatNumber(stats.respondents)}
          subtitle="Akumulasi sasaran pada filter aktif"
          color="teal"
          icon={<Activity size={22} />}
        />
        <StatCard
          title="Rerata Capaian"
          value={`${stats.avgHealthy}%`}
          subtitle={`Target resmi: ${stats.targetValue || 19}%`}
          color={stats.avgHealthy >= (stats.targetValue || 19) ? 'emerald' : 'amber'}
          icon={<Activity size={22} />}
        />
        <StatCard
          title="Capaian Terendah"
          value={`${stats.lowestIndicatorPct ?? 0}%`}
          subtitle={
            stats.lowestIndicatorName && stats.lowestIndicatorName !== '-'
              ? `Indikator: ${stats.lowestIndicatorName}`
              : (stats.lowestIndicator && stats.lowestIndicator !== '-'
                  ? `Indikator: ${stats.lowestIndicator.replace(/\s*\(\d+.*?\)/, '')}`
                  : 'Prioritas pembinaan wilayah')
          }
          color="rose"
          icon={<Activity size={22} />}
        />
      </div>

      <ChartCard
        eyebrow="Grafik Capaian Indikator"
        title="Distribusi Persentase Sehat per Indikator"
        description={`Target resmi periode: ${stats.targetValue || 19}%. Indikator di bawah target menjadi prioritas pembinaan masyarakat.`}
      >
        {stats.chartData?.length > 0 ? (
          <ApexChart type="bar" series={chart.series} options={chart.options} height={280} />
        ) : (
          <div className="flex h-48 items-center justify-center text-sm text-slate-400">
            Belum ada data survei untuk grafik indikator.
          </div>
        )}
      </ChartCard>

      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari indikator..."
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
            onClick={handleExport}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download size={14} className="mr-2 inline" />
            Export Rekap
          </button>
        </FilterBar>

        <FilterPanel
          isOpen={showFilters}
          onToggle={() => setShowFilters((value) => !value)}
          onReset={handleReset}
          onApply={handleApply}
          description="Saring hasil survei berdasarkan unit wilayah atau periode."
        >
          <SelectField
            label="Tahun"
            value={filters.year}
            onChange={(value) => handleFilterChange('year', value)}
            options={(options.years || []).map((item) => ({ value: item, label: item }))}
          />
          <SelectField
            label="Periode"
            value={filters.periodId}
            onChange={(value) => handleFilterChange('periodId', value)}
            options={[{ value: '', label: 'Semua Periode' }, ...(options.periods || []).map((p) => ({ value: p.value, label: p.label }))]}
          />
          <SelectField
            label="Kecamatan"
            value={filters.districtId}
            onChange={(value) => handleFilterChange('districtId', value)}
            options={[{ value: '', label: 'Semua Kecamatan' }, ...(options.districts || []).map((item) => ({ value: item.id, label: item.name }))]}
          />
          <SelectField
            label="Puskesmas"
            value={filters.puskesmasId}
            onChange={(value) => handleFilterChange('puskesmasId', value)}
            options={[{ value: '', label: 'Semua Puskesmas' }, ...(options.puskesmas || []).map((item) => ({ value: item.id, label: item.name }))]}
          />
          <SelectField
            label="Desa/Kelurahan"
            value={filters.villageId}
            onChange={(value) => handleFilterChange('villageId', value)}
            options={[{ value: '', label: 'Semua Desa/Kelurahan' }, ...(options.villages || []).map((item) => ({ value: item.id, label: item.name }))]}
          />
        </FilterPanel>

        <div className="p-6">
          <DataTable
            headers={['Indikator', 'Usia Sasaran', 'ART Sasaran', 'Memenuhi (Sehat)', 'Perlu Pembinaan', 'Capaian (%)', 'Target', 'Status', 'Aksi']}
            pagination={meta}
            onPageChange={setPage}
            isLoading={isLoading}
            emptyState="Belum ada data capaian indikator yang sesuai dengan filter saat ini."
          >
            {data.map((record) => (
              <tr key={record.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-800 dark:text-white">{record.name}</div>
                  <div className="text-xs text-slate-400">{record.code}</div>
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                  {record.targetAge}
                </td>
                <td className="px-6 py-4 text-sm font-semibold text-slate-800 dark:text-white">
                  {formatNumber(record.targetRespondents)}
                </td>
                <td className="px-6 py-4 text-sm font-semibold text-emerald-600">
                  {formatNumber(record.healthyCount)}
                </td>
                <td className="px-6 py-4 text-sm font-semibold text-rose-500">
                  {formatNumber(record.unhealthyCount)}
                </td>
                <td className="px-6 py-4 font-bold text-slate-800 dark:text-white">
                  {record.targetRespondents > 0 ? `${record.healthyPct}%` : '-'}
                </td>
                <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                  {record.targetValue}%
                </td>
                <td className="px-6 py-4">
                  <ToneBadge
                    tone={
                      record.status === 'ACHIEVED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : record.status === 'NOT_ACHIEVED'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300'
                    }
                  >
                    {record.statusLabel}
                  </ToneBadge>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <TableActionButton icon={<Eye size={16} />} label="Detail Capaian" onClick={() => setSelectedRecord(record)} />
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        </div>
      </div>

      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title="Detail Capaian Indikator"
        description="Analisis sasaran, capaian, dan sasaran pembinaan kesehatan."
        footer={(
          <button
            type="button"
            onClick={() => setSelectedRecord(null)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Tutup
          </button>
        )}
      >
        {selectedRecord ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <InfoBlock label="Indikator" value={selectedRecord.name} />
              <InfoBlock label="Usia Sasaran" value={selectedRecord.targetAge} />
              <InfoBlock label="ART Sasaran" value={formatNumber(selectedRecord.targetRespondents)} tone="info" />
              <InfoBlock label="Memenuhi (Sehat)" value={`${formatNumber(selectedRecord.healthyCount)} (${selectedRecord.healthyPct}%)`} tone="success" />
              <InfoBlock label="Perlu Pembinaan" value={`${formatNumber(selectedRecord.unhealthyCount)} (${selectedRecord.unhealthyPct}%)`} tone="danger" />
              <InfoBlock label="Target Resmi" value={`${selectedRecord.targetValue}%`} />
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="text-sm font-semibold text-slate-800 dark:text-white">Interpretasi Program</div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Pada wilayah dan periode terpilih, terdapat{' '}
                <strong className="text-rose-600">{formatNumber(selectedRecord.unhealthyCount)} ART</strong> yang belum
                memenuhi kriteria sehat untuk indikator ini. Jumlah ini menjadi sasaran prioritas intervensi dan edukasi kader di lapangan.
              </p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
