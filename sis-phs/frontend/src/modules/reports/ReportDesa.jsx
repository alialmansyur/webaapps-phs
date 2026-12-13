import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, Landmark, RefreshCcw } from 'lucide-react'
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
  fetchDesaReportOptions,
  fetchDesaReportRecords,
  fetchDesaReportStats,
} from '../../services/adminReportsData'
import {
  ApexChart,
  buildChartOptions,
  ChartCard,
  InfoBlock,
  InsightTextCard,
  SelectField,
  ToneBadge,
} from './reportComponents'

const defaultFilters = {
  year: '2026',
  periodId: '',
  villageId: '',
  status: '',
}

function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(value || 0)
}

export default function ReportDesa() {
  const { isLoading: isSkeletonLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)

  const [options, setOptions] = useState({ years: [], periods: [], villages: [], targetValue: 19 })
  const [data, setData] = useState([])
  const [meta, setMeta] = useState(null)
  const [stats, setStats] = useState({
    totalVillages: 0,
    surveyedVillages: 0,
    totalRespondents: 0,
    overallIks: 0,
    targetValue: 19,
    achievedCount: 0,
    notAchievedCount: 0,
    noDataCount: 0,
    lowestIndicator: '-',
    lowestIndicatorPct: 0,
  })
  const [charts, setCharts] = useState({ categories: [], healthyPct: [] })
  const [strongest, setStrongest] = useState(null)
  const [weakest, setWeakest] = useState(null)

  const [appliedFilters, setAppliedFilters] = useState(filters)
  const appliedFiltersJson = JSON.stringify(appliedFilters)

  useEffect(() => {
    fetchDesaReportOptions()
      .then((res) => {
        if (res) setOptions(res)
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    setIsLoading(true)
    const activeFilters = JSON.parse(appliedFiltersJson)

    Promise.all([
      fetchDesaReportRecords({ page, perPage: 10, search, ...activeFilters }),
      fetchDesaReportStats({ search, ...activeFilters }),
    ])
      .then(([recordsRes, statsRes]) => {
        if (recordsRes) {
          setData(recordsRes.data || [])
          setMeta(recordsRes.meta || null)
          if (recordsRes.charts) setCharts(recordsRes.charts)
          if (recordsRes.strongest) setStrongest(recordsRes.strongest)
          if (recordsRes.weakest) setWeakest(recordsRes.weakest)
        }
        if (statsRes) {
          setStats(statsRes)
        }
      })
      .catch(console.error)
      .finally(() => setIsLoading(false))
  }, [page, search, appliedFiltersJson])

  const chart = useMemo(() => {
    const cats = charts.categories || []
    const pcts = charts.healthyPct || []
    return {
      series: [
        { name: '% Sehat (PHS)', data: pcts },
      ],
      options: buildChartOptions({
        chartType: 'bar',
        categories: cats.map((name) => name.replace(/^Desa\s+/i, '')),
        colors: ['#10b981'],
        showLegend: false,
        tooltipFormatter: (value) => `${value}%`,
      }),
    }
  }, [charts])

  const activeFilterCount = Object.values(appliedFilters).filter(Boolean).length + (search ? 1 : 0)

  const handleFilterChange = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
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
      const res = await fetchDesaReportRecords({ page: 1, perPage: 999, search, ...appliedFilters })
      const exportRows = res?.data || []
      exportRowsToExcel({
        filename: 'laporan-capaian-desa-puskesmas',
        sheetName: 'Capaian Desa',
        columns: ['Desa', 'Kecamatan', 'Puskesmas', 'Responden', '% Sehat (PHS)', 'Target', 'Status', 'Indikator Terendah'],
        rows: exportRows.map((row) => [
          row.villageName,
          row.districtName,
          row.puskesmasName,
          row.artTotal,
          `${row.iks}%`,
          `${row.targetValue}%`,
          row.statusLabel,
          row.lowestIndicator,
        ]),
      })
    } catch (err) {
      console.error(err)
    }
  }

  if (isSkeletonLoading) {
    return (
      <AdminDataPageSkeleton
        title="Laporan Capaian Desa"
        description="Rekap capaian desa wilayah kerja Puskesmas berdasarkan target PHS."
        icon={<Landmark size={22} />}
        tableColumnCount={8}
        filterFieldCount={4}
        chartCount={2}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-start gap-3">
          <div className="master-primary-icon p-3">
            <Landmark size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Laporan Capaian Desa</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Rekap capaian desa wilayah kerja Puskesmas terhadap target PHS ({stats.targetValue || 19}%).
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
            Export Ringkas
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Desa Terdata"
          value={`${stats.surveyedVillages || 0} / ${stats.totalVillages || 0}`}
          subtitle="Desa memiliki survei"
          color="blue"
          icon={<Landmark size={22} />}
        />
        <StatCard
          title="Total Responden"
          value={formatNumber(stats.totalRespondents)}
          subtitle="ART disurvei di wilayah binaan"
          color="teal"
          icon={<Landmark size={22} />}
        />
        <StatCard
          title="% Individu Sehat (PHS)"
          value={`${stats.overallIks}%`}
          subtitle={`Target resmi: ${stats.targetValue}%`}
          color={stats.overallIks >= stats.targetValue ? 'emerald' : 'amber'}
          icon={<Landmark size={22} />}
        />
        <StatCard
          title="Capaian Terendah"
          value={`${stats.lowestIndicatorPct ?? 0}%`}
          subtitle={
            stats.lowestIndicator && stats.lowestIndicator !== '-'
              ? `Indikator: ${stats.lowestIndicator}`
              : 'Prioritas pembinaan wilayah'
          }
          color="rose"
          icon={<Landmark size={22} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <ChartCard
          eyebrow="Distribusi Capaian Desa"
          title="% Individu Sehat per Desa"
          description={`Garis target resmi: ${stats.targetValue}%. Desa di bawah target memerlukan intervensi.`}
          className="xl:col-span-2"
        >
          {charts.categories?.length > 0 ? (
            <ApexChart type="bar" series={chart.series} options={chart.options} height={320} />
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Belum ada data survei untuk grafik.
            </div>
          )}
        </ChartCard>
        <InsightTextCard
          title="Highlight Wilayah"
          accent="emerald"
          description="Ringkasan desa terkuat dan area yang memerlukan pembinaan terpadu."
          items={[
            {
              label: 'Desa Capaian Tertinggi',
              caption: strongest ? `${strongest.villageName} (${formatNumber(strongest.artTotal)} responden)` : 'Belum ada data',
              value: strongest ? `${strongest.iks}%` : '-',
            },
            {
              label: 'Desa Memerlukan Perhatian',
              caption: weakest ? `${weakest.villageName} (Isu: ${weakest.lowestIndicator})` : 'Belum ada data',
              value: weakest ? `${weakest.iks}%` : '-',
            },
            {
              label: 'Status Wilayah Kerja',
              caption: `${stats.achievedCount || 0} Tercapai • ${stats.notAchievedCount || 0} Belum • ${stats.noDataCount || 0} Tanpa Data`,
              value: `${stats.totalVillages || 0} Desa`,
            },
          ]}
        />
      </div>

      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari nama desa..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          leftSlot={
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeFilterCount ? `${activeFilterCount} filter aktif` : 'Belum ada filter aktif'}
            </div>
          }
        >
          <button
            type="button"
            onClick={handleExport}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download size={14} className="mr-2 inline" />
            Export Data
          </button>
        </FilterBar>

        <FilterPanel
          isOpen={showFilters}
          onToggle={() => setShowFilters((value) => !value)}
          onReset={handleReset}
          onApply={handleApply}
          description="Saring laporan berdasarkan periode dan status capaian."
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
            label="Desa"
            value={filters.villageId}
            onChange={(value) => handleFilterChange('villageId', value)}
            options={[{ value: '', label: 'Semua Desa Binaan' }, ...(options.villages || []).map((item) => ({ value: item.id, label: item.name }))]}
          />
          <SelectField
            label="Status Capaian"
            value={filters.status}
            onChange={(value) => handleFilterChange('status', value)}
            options={[
              { value: '', label: 'Semua Status' },
              { value: 'ACHIEVED', label: 'Tercapai' },
              { value: 'NOT_ACHIEVED', label: 'Belum Tercapai' },
              { value: 'NO_DATA', label: 'Belum Ada Data' },
            ]}
          />
        </FilterPanel>

        <div className="p-6">
          <DataTable
            headers={['Desa', 'Kecamatan', 'Responden', '% Sehat (PHS)', 'Target', 'Status', 'Indikator Terendah', 'Aksi']}
            pagination={meta}
            onPageChange={setPage}
            isLoading={isLoading}
            emptyState="Belum ada data desa yang cocok dengan filter aktif."
          >
            {data.map((record) => (
              <tr key={record.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-800 dark:text-white">{record.villageName}</div>
                  <div className="text-xs text-slate-400">{record.puskesmasName}</div>
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">{record.districtName}</td>
                <td className="px-6 py-4 text-sm font-semibold text-slate-800 dark:text-white">{formatNumber(record.artTotal)}</td>
                <td className="px-6 py-4 font-bold text-slate-800 dark:text-white">
                  {record.artTotal > 0 ? `${record.iks}%` : '-'}
                </td>
                <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{record.targetValue}%</td>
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
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                  {record.lowestIndicator}
                  {record.lowestIndicatorPct !== null && record.lowestIndicatorPct !== undefined ? (
                    <span className="ml-1 text-xs text-slate-400">({record.lowestIndicatorPct}%)</span>
                  ) : null}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <TableActionButton icon={<Eye size={16} />} label="Detail Desa" onClick={() => setSelectedRecord(record)} />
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
        title={selectedRecord ? `Detail Capaian ${selectedRecord.villageName}` : 'Detail Desa'}
        description="Rincian capaian indikator survei terpadu dan status capaian target."
        footer={(
          <button
            type="button"
            onClick={() => setSelectedRecord(null)}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Tutup
          </button>
        )}
      >
        {selectedRecord ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              <InfoBlock label="Desa" value={selectedRecord.villageName} />
              <InfoBlock label="Puskesmas" value={selectedRecord.puskesmasName} />
              <InfoBlock label="Kecamatan" value={selectedRecord.districtName} />
              <InfoBlock label="Total Responden" value={formatNumber(selectedRecord.artTotal)} />
              <InfoBlock
                label="% Individu Sehat (PHS)"
                value={selectedRecord.artTotal > 0 ? `${selectedRecord.iks}%` : '0%'}
                tone={selectedRecord.status === 'ACHIEVED' ? 'success' : selectedRecord.status === 'NOT_ACHIEVED' ? 'danger' : 'neutral'}
              />
              <InfoBlock label="Target Periode" value={`${selectedRecord.targetValue}%`} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h4 className="mb-3 text-sm font-bold text-slate-800 dark:text-white">Rincian Capaian Indikator Terpadu</h4>
              <div className="divide-y divide-slate-100 overflow-x-auto dark:divide-slate-800">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="py-2">Indikator</th>
                      <th className="py-2">Sasaran (ART)</th>
                      <th className="py-2">Memenuhi (Sehat)</th>
                      <th className="py-2">Perlu Pembinaan</th>
                      <th className="py-2 text-right">Capaian %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {Object.values(selectedRecord.indicators || {}).map((ind, i) => (
                      <tr key={i} className="text-slate-700 dark:text-slate-300">
                        <td className="py-2 font-medium">
                          {ind.name}
                          <span className="block text-[10px] text-slate-400">Usia &ge; {ind.min_age} th</span>
                        </td>
                        <td className="py-2">{formatNumber(ind.target_respondents)}</td>
                        <td className="py-2 font-semibold text-emerald-600">{formatNumber(ind.healthy_count)}</td>
                        <td className="py-2 font-semibold text-rose-500">{formatNumber(ind.unhealthy_count)}</td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-white">{ind.healthy_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
