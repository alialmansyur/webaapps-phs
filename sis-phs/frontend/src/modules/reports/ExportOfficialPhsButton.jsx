import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import {
  downloadOfficialPhsExcel,
  fetchSurveyIndicatorOptions,
} from '../../services/adminReportsData'
import { DateField, SelectField } from './reportComponents'

const emptyExportFilters = {
  startDate: '',
  endDate: '',
  year: '',
  periodId: '',
  districtId: '',
  puskesmasId: '',
  villageId: '',
  healthStatus: '',
  puskesmasValidationStatus: '',
  dinkesValidationStatus: '',
}

/**
 * Reusable "Export Format Resmi PHS" button with filter modal.
 * Streams the official 33-column respondent-level PHS Excel (.xls) from the backend.
 */
export function ExportOfficialPhsButton({ initialFilters = {} }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(emptyExportFilters)
  const [options, setOptions] = useState({
    years: [],
    periods: [],
    districts: [],
    puskesmas: [],
    villages: [],
  })

  useEffect(() => {
    if (!isOpen) return
    fetchSurveyIndicatorOptions({
      districtId: filters.districtId,
      puskesmasId: filters.puskesmasId,
    })
      .then((res) => {
        if (res) setOptions(res)
      })
      .catch(console.error)
  }, [isOpen, filters.districtId, filters.puskesmasId])

  const handleOpen = () => {
    setError('')
    const hasInitialDateRange = Boolean(initialFilters.startDate || initialFilters.endDate)
    const rawPeriod = initialFilters.periodId || initialFilters.period || ''
    const normalizedPeriodId = /^\d+$/.test(String(rawPeriod)) ? String(rawPeriod) : ''

    setFilters({
      startDate: initialFilters.startDate || '',
      endDate: initialFilters.endDate || '',
      year: hasInitialDateRange ? '' : (initialFilters.year || ''),
      periodId: hasInitialDateRange ? '' : normalizedPeriodId,
      districtId: initialFilters.districtId || '',
      puskesmasId: initialFilters.puskesmasId || '',
      villageId: initialFilters.villageId || '',
      healthStatus: initialFilters.healthStatus || '',
      puskesmasValidationStatus: initialFilters.puskesmasValidationStatus || '',
      dinkesValidationStatus: initialFilters.dinkesValidationStatus || '',
    })
    setIsOpen(true)
  }

  const handleChange = (key, value) => {
    setError('')
    setFilters((current) => {
      const next = { ...current, [key]: value }
      if (key === 'districtId') {
        next.puskesmasId = ''
        next.villageId = ''
      }
      if (key === 'puskesmasId') {
        next.villageId = ''
      }
      if (key === 'year') {
        next.periodId = ''
        if (value) {
          next.startDate = ''
          next.endDate = ''
        }
      }
      if (key === 'periodId' && value) {
        next.startDate = ''
        next.endDate = ''
      }
      if ((key === 'startDate' || key === 'endDate') && value) {
        next.year = ''
        next.periodId = ''
      }
      return next
    })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      setError('Tanggal mulai tidak boleh lebih besar dari tanggal selesai.')
      return
    }

    setIsExporting(true)
    try {
      await downloadOfficialPhsExcel(filters)
      setIsOpen(false)
    } catch (err) {
      console.error(err)
      setError(err?.message || 'Gagal mengekspor data Format Resmi PHS.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
      >
        <Download size={16} />
        Export Format Resmi PHS
      </button>

      <Modal
        open={isOpen}
        onClose={() => {
          if (!isExporting) setIsOpen(false)
        }}
        title="Export Format Resmi PHS"
        description="Atur filter tanggal, periode, wilayah, atau status validasi untuk mengunduh laporan Format Resmi PHS (33 kolom per responden, .xls)."
        footer={(
          <>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                setError('')
                setFilters(emptyExportFilters)
              }}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Reset Filter
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => setIsOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="official-phs-export-form"
              disabled={isExporting}
              className="master-primary-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Download size={16} />
              {isExporting ? 'Mengexport...' : 'Export Excel'}
            </button>
          </>
        )}
      >
        <form id="official-phs-export-form" onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label="Tanggal Mulai"
              value={filters.startDate}
              onChange={(value) => handleChange('startDate', value)}
            />
            <DateField
              label="Tanggal Selesai"
              value={filters.endDate}
              onChange={(value) => handleChange('endDate', value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Tahun"
              value={filters.year}
              onChange={(value) => handleChange('year', value)}
              options={[
                { value: '', label: 'Semua Tahun' },
                ...(options.years || []).map((item) => ({ value: item, label: item })),
              ]}
            />
            <SelectField
              label="Periode"
              value={filters.periodId}
              onChange={(value) => handleChange('periodId', value)}
              options={[
                { value: '', label: 'Semua Periode' },
                ...(options.periods || [])
                  .filter((p) => !filters.year || String(p.year) === String(filters.year))
                  .map((p) => ({ value: p.value, label: p.label })),
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField
              label="Kecamatan"
              value={filters.districtId}
              onChange={(value) => handleChange('districtId', value)}
              options={[
                { value: '', label: 'Semua Kecamatan' },
                ...(options.districts || []).map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
            <SelectField
              label="Puskesmas"
              value={filters.puskesmasId}
              onChange={(value) => handleChange('puskesmasId', value)}
              options={[
                { value: '', label: 'Semua Puskesmas' },
                ...(options.puskesmas || []).map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
            <SelectField
              label="Desa/Kelurahan"
              value={filters.villageId}
              onChange={(value) => handleChange('villageId', value)}
              options={[
                { value: '', label: 'Semua Desa/Kelurahan' },
                ...(options.villages || []).map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField
              label="Kesimpulan PHS"
              value={filters.healthStatus}
              onChange={(value) => handleChange('healthStatus', value)}
              options={[
                { value: '', label: 'Semua Kesimpulan' },
                { value: 'SEHAT', label: 'Perilaku Hidup Sehat' },
                { value: 'TIDAK_SEHAT', label: 'Perilaku Hidup Tidak Sehat' },
              ]}
            />
            <SelectField
              label="Validasi Puskesmas"
              value={filters.puskesmasValidationStatus}
              onChange={(value) => handleChange('puskesmasValidationStatus', value)}
              options={[
                { value: '', label: 'Semua Status' },
                { value: 'VALID', label: 'Valid' },
                { value: 'INVALID', label: 'Tidak Valid' },
                { value: 'PENDING', label: 'Belum Divalidasi' },
              ]}
            />
            <SelectField
              label="Validasi Kab/Kota"
              value={filters.dinkesValidationStatus}
              onChange={(value) => handleChange('dinkesValidationStatus', value)}
              options={[
                { value: '', label: 'Semua Status' },
                { value: 'VALID', label: 'Valid' },
                { value: 'INVALID', label: 'Tidak Valid' },
                { value: 'PENDING', label: 'Belum Divalidasi' },
              ]}
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
