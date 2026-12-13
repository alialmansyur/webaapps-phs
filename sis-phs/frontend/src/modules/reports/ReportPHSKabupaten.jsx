import { useEffect, useMemo, useState } from 'react'
import { Building2, Download, Eye, RefreshCcw } from 'lucide-react'
import { StatCard } from '../../components/ui/StatCard'
import { FilterBar } from '../../components/ui/FilterBar'
import { DataTable } from '../../components/ui/DataTable'
import { FilterPanel } from '../../components/ui/FilterPanel'
import { Modal } from '../../components/ui/Modal'
import { AdminDataPageSkeleton } from '../../components/ui/AdminDataPageSkeleton'
import { TableActionButton } from '../../components/ui/TableActionButton'
import { useAdminPageSkeleton } from '../../hooks/useAdminPageSkeleton'
import { exportPHSReportToExcel } from '../../utils/exportExcelComplex'
import {
  fetchPHSKabupatenOptions,
  fetchPHSKabupatenRecords,
  fetchPHSKabupatenStats,
} from '../../services/adminReportsData'
import {
  InfoBlock,
  SelectField,
  DateField,
} from './reportComponents'
import { ExportOfficialPhsButton } from './ExportOfficialPhsButton'

const defaultFilters = {
  year: new Date().getFullYear().toString(),
  startDate: '',
  endDate: '',
  districtId: '',
  puskesmasId: '',
  villageId: '',
}

function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(value || 0)
}

export default function ReportPHSKabupaten() {
  const { isLoading: isSkeletonLoading, triggerSkeleton } = useAdminPageSkeleton()
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)

  const [options, setOptions] = useState({ years: [], districts: [], puskesmas: [], villages: [] })
  const [data, setData] = useState([])
  const [meta, setMeta] = useState(null)
  const [stats, setStats] = useState({ districts: 0, puskesmas: 0, villages: 0, artTotal: 0, avgHealthy: 0, avgUnhealthy: 0 })
  const [districtTotalRow, setDistrictTotalRow] = useState(null)
  const [indicators, setIndicators] = useState([])
  const [ageBrackets, setAgeBrackets] = useState([])
  const [appliedFilters, setAppliedFilters] = useState(defaultFilters)
  const appliedFiltersJson = JSON.stringify(appliedFilters)

  useEffect(() => {
    fetchPHSKabupatenOptions({ districtId: filters.districtId, puskesmasId: filters.puskesmasId })
      .then(res => setOptions(res))
      .catch(console.error)
  }, [filters.districtId, filters.puskesmasId])

  useEffect(() => {
    setIsLoading(true)
    const activeFilters = JSON.parse(appliedFiltersJson)
    if (!activeFilters.year && !activeFilters.startDate && !activeFilters.endDate && options.years.length > 0) {
      activeFilters.year = options.years[0]
    }
    
    Promise.all([
      fetchPHSKabupatenRecords({ page, perPage: 10, search, ...activeFilters }),
      fetchPHSKabupatenStats({ search, ...activeFilters })
    ]).then(([recordsRes, statsRes]) => {
      setData(recordsRes?.data || [])
      setMeta(recordsRes?.meta || null)
      if (recordsRes?.indicators) {
        setIndicators(recordsRes.indicators)
      }
      if (recordsRes?.ageBrackets) {
        setAgeBrackets(recordsRes.ageBrackets)
      }
      if (recordsRes?.districtTotalRow) {
        setDistrictTotalRow(recordsRes.districtTotalRow)
      }
      setStats({
        districts: statsRes?.totalDistricts || statsRes?.districts || 0,
        puskesmas: statsRes?.totalPuskesmas || statsRes?.puskesmas || 0,
        villages: statsRes?.totalVillages || statsRes?.villages || 0,
        artTotal: statsRes?.artTotal || 0,
        avgHealthy: statsRes?.avgHealthyPct !== undefined ? statsRes.avgHealthyPct : (statsRes?.avgHealthy || 0),
        avgUnhealthy: statsRes?.avgHealthyPct !== undefined ? Math.max(0, 100 - statsRes.avgHealthyPct) : 0,
      })
    }).catch(console.error).finally(() => setIsLoading(false))
  }, [page, search, appliedFiltersJson, options.years])

  const dynamicAgeBrackets = useMemo(() => {
    return ageBrackets.length > 0 ? ageBrackets : [
      { age: 10, key: 'art_age_10', label: 'Jumlah Individu/ anggota rumah tangga umur ≥ 10 tahun yang disurvei', short_label: 'ART ≥ 10 th' },
      { age: 15, key: 'art_age_15', label: 'Jumlah Individu/ anggota rumah tangga umur ≥ 15 tahun yang disurvei', short_label: 'ART ≥ 15 th' },
    ]
  }, [ageBrackets])

  const dynamicIndicators = useMemo(() => {
    return indicators.length > 0 ? indicators : [
      { id: 5, code: 'IND_BUAH_SAYUR', short_name: 'Buah/Sayur', min_age: 10, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang konsumsi buah dan/atau sayur' },
      { id: 3, code: 'IND_AKTIVITAS_FISIK', short_name: 'Aktivitas Fisik', min_age: 10, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang melakukan aktivitas fisik' },
      { id: 4, code: 'IND_CUCI_TANGAN', short_name: 'Cuci Tangan', min_age: 10, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang mencuci tangan dengan benar' },
      { id: 6, code: 'IND_MEROKOK', short_name: 'Tidak Merokok', min_age: 10, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang tidak merokok' },
      { id: 1, code: 'IND_TEKANAN_DARAH', short_name: 'Cek TD', min_age: 15, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 15 tahun yang melakukan cek tekanan darah' },
      { id: 2, code: 'IND_GULA_DARAH', short_name: 'Cek Gula', min_age: 15, header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 15 tahun yang melakukan cek gula darah' },
    ]
  }, [indicators])

  const tableHeaders = useMemo(() => {
    const headers = ['No', 'Kecamatan', 'Puskesmas', 'Desa / Kel', 'Total ART Disurvei']
    dynamicAgeBrackets.forEach((bracket) => {
      headers.push(bracket.short_label || `ART ≥ ${bracket.age} th`)
    })
    dynamicIndicators.forEach((ind) => {
      headers.push(`${ind.short_name || ind.name} (≥${ind.min_age} th)`)
    })
    headers.push('Individu Sehat', '% Sehat', 'Individu Tidak Sehat', '% Tidak Sehat', 'Aksi')
    return headers
  }, [dynamicAgeBrackets, dynamicIndicators])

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
    const resetFilters = { ...defaultFilters, year: options.years[0] || '' }
    setFilters(resetFilters)
    setAppliedFilters(resetFilters)
    setPage(1)
  }

  const handleApply = () => {
    setAppliedFilters(filters)
    setPage(1)
  }

  const handleExport = async () => {
    try {
      const res = await fetchPHSKabupatenRecords({ page: 1, perPage: 999, search, ...appliedFilters })
      const exportRows = res?.data || []
      exportPHSReportToExcel({
        filename: `rekap-phs-kabupaten-${appliedFilters.year || new Date().getFullYear()}`,
        sheetName: 'PHS Kabupaten',
        ageBrackets: res?.ageBrackets || dynamicAgeBrackets,
        indicators: res?.indicators || dynamicIndicators,
        rows: exportRows,
        districtTotalRow: res?.districtTotalRow || districtTotalRow,
      })
    } catch(err) {
      console.error(err)
    }
  }

  if (isSkeletonLoading) {
    return (
      <AdminDataPageSkeleton
        title="Rekap PHBS Kabupaten"
        description="Format rekap kabupaten mengikuti struktur dokumen PHS Kab untuk kebutuhan ekspor dan pelaporan berjenjang."
        icon={<Building2 size={22} />}
        tableColumnCount={12}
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
            <Building2 size={22} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Rekap PHS Kabupaten</h2>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Rekap berjenjang kecamatan, puskesmas, dan desa/kelurahan yang mengikuti standar survei PHS 2026 dan matriks penilaian aktif.</p>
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
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Kecamatan" value={formatNumber(stats.districts)} subtitle="Masuk pada hasil filter aktif" color="blue" icon={<Building2 size={22} />} />
        <StatCard title="Puskesmas" value={formatNumber(stats.puskesmas)} subtitle="Unit pelapor pada rekap" color="teal" icon={<Building2 size={22} />} />
        <StatCard title="Desa/Kelurahan" value={formatNumber(stats.villages)} subtitle="Baris rekap yang siap diekspor" color="emerald" icon={<Building2 size={22} />} />
        <StatCard title="Rerata Sehat" value={`${stats.avgHealthy}%`} subtitle={`Tidak sehat rata-rata ${stats.avgUnhealthy}%`} color="amber" icon={<Building2 size={22} />} />
      </div>



      <div className="master-card-shell flex flex-col overflow-hidden">
        <FilterBar
          placeholder="Cari kecamatan, puskesmas, atau desa/kelurahan..."
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          leftSlot={<div className="text-xs font-medium text-slate-500 dark:text-slate-400">{activeFilterCount > 0 ? `${activeFilterCount} filter aktif` : 'Belum ada filter aktif'}</div>}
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
          description="Gunakan filter di bawah ini untuk melihat indikator pada rentang yang lebih spesifik."
          summary={`Menampilkan baris dari filter aktif.`}
        >
          <SelectField
            label="Tahun"
            value={filters.year}
            onChange={(value) => {
              const next = { ...filters, year: value }
              if (value) {
                next.startDate = ''
                next.endDate = ''
              }
              setFilters(next)
              setPage(1)
            }}
            options={[{ value: '', label: 'Semua Tahun' }, ...options.years.map((item) => ({ value: item, label: item }))]}
          />
          <DateField
            label="Tanggal Mulai"
            value={filters.startDate}
            onChange={(value) => {
              const next = { ...filters, startDate: value }
              if (value) next.year = ''
              setFilters(next)
              setPage(1)
            }}
          />
          <DateField
            label="Tanggal Selesai"
            value={filters.endDate}
            onChange={(value) => {
              const next = { ...filters, endDate: value }
              if (value) next.year = ''
              setFilters(next)
              setPage(1)
            }}
          />
          <SelectField
            label="Kecamatan"
            value={filters.districtId}
            onChange={(value) => handleFilterChange('districtId', value)}
            options={[{ value: '', label: 'Semua Kecamatan' }, ...options.districts.map((item) => ({ value: item.id, label: item.name }))]}
          />
          <SelectField
            label="Puskesmas"
            value={filters.puskesmasId}
            onChange={(value) => handleFilterChange('puskesmasId', value)}
            options={[{ value: '', label: 'Semua Puskesmas' }, ...options.puskesmas.map((item) => ({ value: item.id, label: item.name }))]}
          />
          <SelectField
            label="Desa/Kelurahan"
            value={filters.villageId}
            onChange={(value) => handleFilterChange('villageId', value)}
            options={
              options.villages?.length > 0
                ? [{ value: '', label: 'Semua Desa/Kelurahan' }, ...options.villages.map((item) => ({ value: item.id, label: item.name }))]
                : [{ value: '', label: 'Pilih Kecamatan/Puskesmas dahulu' }]
            }
            disabled={!options.villages || options.villages.length === 0}
          />
        </FilterPanel>



        <div className="p-6 space-y-6">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900/50 dark:bg-blue-900/20">
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-blue-100 p-2 dark:bg-blue-800">
                <Building2 size={20} className="text-blue-600 dark:text-blue-300" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-blue-900 dark:text-blue-100">Informasi Perhitungan Tabel PHS Kabupaten (Standar PHS 2026)</h3>
                <p className="mt-2 text-sm text-blue-800 dark:text-blue-200">
                  Total individu/ART yang telah disurvei pada filter aktif ini adalah <strong>{formatNumber(stats.artTotal || 0)} ART</strong>. Tabel dan format ekspor mengikuti susunan kelompok umur dan matriks penilaian indikator survei aktif:
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-blue-800 dark:text-blue-200">
                  <li><strong>Konsumsi Buah & Sayur:</strong> Dihitung dari ART yang berumur &ge; 10 tahun (minimal 3 porsi: 2 sayur + 1 buah setiap hari).</li>
                  <li><strong>Aktivitas Fisik, Cuci Tangan, Tidak Merokok:</strong> Dihitung dari ART yang berumur &ge; 10 tahun.</li>
                  <li><strong>Cek Tekanan Darah & Cek Gula Darah:</strong> Dihitung dari ART yang berumur &ge; 15 tahun (minimal 1 kali setahun).</li>
                  <li><strong>Status Sehat & Tidak Sehat:</strong> Sesuai logika matriks <code>ALL_OR_NOTHING</code> — individu berstatus Sehat jika seluruh indikator yang berlaku untuk umurnya terpenuhi, dan Tidak Sehat bila ada satu atau lebih indikator yang belum terpenuhi.</li>
                </ul>
              </div>
            </div>
          </div>

          <DataTable
            headers={tableHeaders}
            pagination={meta}
            onPageChange={setPage}
            isLoading={isLoading}
            emptyState="Belum ada data rekap PHS yang cocok dengan filter saat ini."
            minWidth="min-w-[2400px]"
          >
            {districtTotalRow && districtTotalRow.artTotal > 0 ? (
              <tr className="border-b-2 border-slate-300 bg-slate-100 font-bold dark:border-slate-700 dark:bg-slate-800/80">
                <td className="px-6 py-4 text-sm font-bold text-slate-900 dark:text-white" colSpan={4}>
                  TOTAL KABUPATEN
                </td>
                <td className="px-6 py-4 text-center text-sm font-bold text-slate-900 dark:text-white">{formatNumber(districtTotalRow.artTotal)}</td>
                {dynamicAgeBrackets.map((bracket) => {
                  const val = districtTotalRow[bracket.key] !== undefined ? districtTotalRow[bracket.key] : (bracket.age === 10 ? districtTotalRow.artAge10 : districtTotalRow.artAge15)
                  return (
                    <td key={bracket.key} className="px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-300">
                      {formatNumber(val || 0)}
                    </td>
                  )
                })}

                {dynamicIndicators.map((ind) => {
                  const indData = districtTotalRow.indicators?.[ind.code]
                  const count = indData?.healthy ?? indData?.healthy_count ?? 0
                  return (
                    <td key={ind.code} className="px-6 py-4 text-center text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {formatNumber(count)}
                    </td>
                  )
                })}

                <td className="px-6 py-4 text-center text-sm font-bold text-emerald-600 dark:text-emerald-400">{formatNumber(districtTotalRow.healthyIndividuals)}</td>
                <td className="px-6 py-4 text-center text-sm font-bold text-emerald-600 dark:text-emerald-400">{districtTotalRow.iks}%</td>
                <td className="px-6 py-4 text-center text-sm font-bold text-rose-500 dark:text-rose-400">{formatNumber(districtTotalRow.unhealthyIndividuals)}</td>
                <td className="px-6 py-4 text-center text-sm font-bold text-rose-500 dark:text-rose-400">{districtTotalRow.artTotal > 0 ? (100 - districtTotalRow.iks).toFixed(0) + '%' : '-'}</td>
                <td className="px-6 py-4 text-center text-xs text-slate-400">-</td>
              </tr>
            ) : null}
            {data.map((record, index) => {
              const rowNumber = meta ? (meta.page - 1) * meta.perPage + index + 1 : index + 1
              const healthyPctStr = record.artTotal > 0 ? `${record.iks !== undefined ? record.iks : Math.round((record.healthyIndividuals / record.artTotal) * 100)}%` : '-'
              const unhealthyPctStr = record.artTotal > 0 ? `${record.iks !== undefined ? Math.max(0, 100 - record.iks).toFixed(0) : Math.round((record.unhealthyIndividuals / record.artTotal) * 100)}%` : '-'
              return (
                <tr key={record.id} className="align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40">
                  <td className="px-6 py-4 text-sm font-medium text-slate-800 dark:text-white">{rowNumber}</td>
                  <td className="px-6 py-4 font-medium text-slate-800 dark:text-white">{record.districtName}</td>
                  <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">{record.puskesmasName}</td>
                  <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">{record.villageName}</td>

                  <td className="px-6 py-4 text-sm text-center font-medium text-slate-800 dark:text-slate-200">{formatNumber(record.artTotal)}</td>
                  {dynamicAgeBrackets.map((bracket) => {
                    const val = record[bracket.key] !== undefined ? record[bracket.key] : (bracket.age === 10 ? record.artAge10 : record.artAge15)
                    return (
                      <td key={bracket.key} className="px-6 py-4 text-sm text-center text-slate-600 dark:text-slate-300">
                        {record.artTotal > 0 ? formatNumber(val || 0) : '-'}
                      </td>
                    )
                  })}

                  {dynamicIndicators.map((ind) => {
                    const indData = record.indicators?.[ind.code]
                    const count = indData?.healthy_count ?? (record[`ind_${ind.id}_healthy`] || 0)
                    return (
                      <td key={ind.code} className="px-6 py-4 text-sm text-center font-medium text-emerald-600 dark:text-emerald-400">
                        {record.artTotal > 0 ? formatNumber(count) : '-'}
                      </td>
                    )
                  })}

                  <td className="px-6 py-4 text-sm text-center font-bold text-emerald-600 dark:text-emerald-400">{record.artTotal > 0 ? formatNumber(record.healthyIndividuals) : '-'}</td>
                  <td className="px-6 py-4 text-sm text-center font-bold text-emerald-600 dark:text-emerald-400">{healthyPctStr}</td>
                  <td className="px-6 py-4 text-sm text-center font-bold text-rose-500 dark:text-rose-400">{record.artTotal > 0 ? formatNumber(record.unhealthyIndividuals) : '-'}</td>
                  <td className="px-6 py-4 text-sm text-center font-bold text-rose-500 dark:text-rose-400">{unhealthyPctStr}</td>

                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                      <TableActionButton icon={<Eye size={16} />} label="Detail Rekap PHS Kabupaten" onClick={() => setSelectedRecord(record)} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        </div>
      </div>

      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title="Detail Rekap PHBS Kabupaten"
        description="Melihat komposisi ART dan capaian indikator utama pada baris rekap kabupaten."
        footer={(
          <button type="button" onClick={() => setSelectedRecord(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
            Tutup
          </button>
        )}
      >
        {selectedRecord ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <InfoBlock label="Kecamatan" value={selectedRecord.districtName} />
              <InfoBlock label="Puskesmas" value={selectedRecord.puskesmasName} />
              <InfoBlock label="Desa/Kelurahan" value={selectedRecord.villageName} />
              <InfoBlock label="Total ART" value={formatNumber(selectedRecord.artTotal)} tone="info" />
              <InfoBlock label="ART >= 5 Tahun" value={formatNumber(selectedRecord.artAge5)} />
              <InfoBlock label="ART >= 10 Tahun" value={formatNumber(selectedRecord.artAge10)} />
              <InfoBlock label="ART >= 15 Tahun" value={formatNumber(selectedRecord.artAge15)} />
              <InfoBlock label="Total Responden" value={formatNumber(selectedRecord.totalFamilies)} tone="info" />
              <InfoBlock label="Data Sehat" value={selectedRecord.totalFamilies > 0 ? `${formatNumber(selectedRecord.healthyFamilies)} (${selectedRecord.healthyPct}%)` : '-'} tone="success" />
              <InfoBlock label="Data Tidak Sehat" value={selectedRecord.totalFamilies > 0 ? `${formatNumber(selectedRecord.unhealthyFamilies)} (${selectedRecord.unhealthyPct}%)` : '-'} tone="warning" />
            </div>
            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
              <h4 className="mb-3 text-sm font-semibold text-slate-800 dark:text-white">Capaian Indikator (Berdasarkan Total ART)</h4>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <InfoBlock label="Buah & Sayur" value={selectedRecord.artTotal > 0 ? `${selectedRecord.fruitVegetableTotalPct}%` : '-'} />
                <InfoBlock label="Aktivitas Fisik" value={selectedRecord.artTotal > 0 ? `${selectedRecord.physicalActivityTotalPct}%` : '-'} />
                <InfoBlock label="Cuci Tangan" value={selectedRecord.artTotal > 0 ? `${selectedRecord.handWashingTotalPct}%` : '-'} />
                <InfoBlock label="Tidak Merokok" value={selectedRecord.artTotal > 0 ? `${selectedRecord.noSmokingTotalPct}%` : '-'} />
                <InfoBlock label="Cek Tekanan Darah" value={selectedRecord.artTotal > 0 ? `${selectedRecord.bloodPressureCheckTotalPct}%` : '-'} />
                <InfoBlock label="Cek Gula Darah" value={selectedRecord.artTotal > 0 ? `${selectedRecord.bloodSugarCheckTotalPct}%` : '-'} />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}


