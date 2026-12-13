import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  PlusCircle,
  FileEdit,
  Calendar,
  Clock,
  ArrowRight,
  Sparkles,
  MapPin,
  ChevronRight,
  TrendingUp,
  FileText,
  HeartPulse,
  Compass,
  CheckCircle2,
  AlertCircle,
  ClipboardCheck,
  Activity,
  BarChart3,
} from 'lucide-react'
import { DashboardBarChart, DashboardDonutChart, ProgressLine, statusClass } from './DashboardToolkit'
import { dashboardStatusTone } from './roleDashboardLayouts'
import { getDashboardData } from '../../services/api'
import DashboardSkeleton from './DashboardSkeleton'

export default function DashboardSurveyor() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('week')
  const [chartView, setChartView] = useState('rt')
  const [dashboardData, setDashboardData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getDashboardData('kader', filter)
      .then((res) => {
        setDashboardData(res)
        const availableFilters = Array.isArray(res?.filters) ? res.filters : []
        const activeFilter = String(res?.selectedFilter || '')

        if (activeFilter && activeFilter !== filter) {
          setFilter(activeFilter)
        } else if (!filter && availableFilters.length > 0) {
          setFilter(String(availableFilters[0].value))
        }

        setLoading(false)
      })
      .catch((err) => {
        console.error('Failed to load kader dashboard:', err)
        setLoading(false)
      })
  }, [filter])

  if (loading || !dashboardData) {
    return <DashboardSkeleton variant="admin" />
  }

  const current = dashboardData.data || {}
  const filters = dashboardData.filters || []
  const selectedFilter = filter || filters?.[0]?.value || 'week'

  const healthKpi = current.healthKpi || {
    totalSurveys: 0,
    healthyCount: 0,
    unhealthyCount: 0,
    healthyPercentage: 0,
    unhealthyPercentage: 0,
  }

  const rtChart = current.rtChart || {
    title: 'Status Perilaku Hidup Sehat per RT',
    categories: [],
    series: [
      { name: 'Sehat', data: [] },
      { name: 'Tidak Sehat', data: [] },
    ],
  }

  const quickActionChips = [
    {
      label: 'Survei Baru',
      icon: PlusCircle,
      path: '/kader/surveys/new',
      color: 'text-emerald-600 dark:text-emerald-400',
      bgHover: 'hover:border-emerald-500',
    },
    {
      label: 'Draft',
      icon: FileEdit,
      path: '/kader/surveys/drafts',
      color: 'text-amber-600 dark:text-amber-400',
      bgHover: 'hover:border-amber-500',
    },
    {
      label: 'Intervensi',
      icon: HeartPulse,
      path: '/kader/interventions/schedule',
      color: 'text-rose-600 dark:text-rose-400',
      bgHover: 'hover:border-rose-500',
    },
    {
      label: 'Riwayat',
      icon: FileText,
      path: '/kader/surveys/history',
      color: 'text-indigo-600 dark:text-indigo-400',
      bgHover: 'hover:border-indigo-500',
    },
    {
      label: 'Wilayah',
      icon: MapPin,
      path: '/kader/profile/wilayah',
      color: 'text-sky-600 dark:text-sky-400',
      bgHover: 'hover:border-sky-500',
    },
  ]

  // Metric helpers
  const getCard = (query) =>
    current.cards?.find((c) => c.label.toLowerCase().includes(query.toLowerCase())) || { value: '-' }

  const draftCount = getCard('draft').value
  const followUpCount = getCard('follow-up').value
  const targetCount = getCard('target').value

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Top Header & Period Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-500/10 border border-teal-200/60 dark:border-teal-500/20 text-[#115e59] dark:text-teal-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kader Siap Bertugas • Sistem Sinkron</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mt-2">
            Semangat Pagi, {current.greeting || 'Kader'}! 👋
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            {current.subtitle || 'Pantau capaian target pengisian kuesioner, selesaikan draft tertunda, dan tindak lanjuti agenda keluarga.'}
          </p>
        </div>

        {/* Filter Pills */}
        {filters.length > 0 && (
          <div className="flex items-center gap-1.5 p-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto shadow-2xs">
            {filters.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilter(String(opt.value))}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  String(selectedFilter) === String(opt.value)
                    ? 'bg-[#115e59] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* KPI Cards: Total Survey | Sehat | Tidak Sehat */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        {/* KPI 1: Total Survey */}
        <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold mb-2">
              <ClipboardCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Total Survey</span>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
              {healthKpi.totalSurveys || 0}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Keluarga telah selesai disurvei
            </p>
          </div>
          <div className="w-13 h-13 rounded-2xl bg-teal-50 dark:bg-teal-500/10 flex items-center justify-center text-[#115e59] dark:text-teal-300 flex-shrink-0">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        {/* KPI 2: Sehat */}
        <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-2 border border-emerald-200/50">
              <HeartPulse className="w-3.5 h-3.5 text-emerald-600" />
              <span>Sehat</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl sm:text-4xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums tracking-tight">
                {healthKpi.healthyCount || 0}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                {healthKpi.healthyPercentage || 0}%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Memenuhi standar hidup sehat
            </p>
          </div>
          <div className="w-13 h-13 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 flex-shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* KPI 3: Tidak Sehat */}
        <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold mb-2 border border-rose-200/50">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
              <span>Tidak Sehat</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl sm:text-4xl font-black text-rose-600 dark:text-rose-400 tabular-nums tracking-tight">
                {healthKpi.unhealthyCount || 0}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100/80 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold">
                {healthKpi.unhealthyPercentage || 0}%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Prioritas edukasi & intervensi
            </p>
          </div>
          <div className="w-13 h-13 rounded-2xl bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 flex-shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Bento Grid Row 1: Signature Neo-SaaS Bento Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8">
        
        {/* Card 1 (lg:col-span-4): Mint/Emerald Hero Card (% Status Perilaku Hidup Sehat) */}
        <div className="lg:col-span-4 rounded-[2rem] bg-gradient-to-br from-emerald-600 via-[#115e59] to-cyan-800 text-white p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden min-h-[360px] shadow-lg shadow-teal-950/10">
          {/* Subtle Ambient Background circles */}
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-10 w-44 h-44 rounded-full bg-black/10 blur-xl pointer-events-none" />

          <div>
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-black uppercase tracking-wider text-white">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Status Perilaku Hidup Sehat (PHS)</span>
            </div>
            
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight mt-3 text-white">
              {healthKpi.healthyPercentage >= 80 ? 'Keluarga Sehat' : (healthKpi.healthyPercentage >= 50 ? 'Keluarga Pra-Sehat' : 'Perlu Intervensi')}
            </h2>
            
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-black tracking-tight">{healthKpi.healthyPercentage ?? 0}%</span>
              <span className="px-2.5 py-1 rounded-full bg-white/25 backdrop-blur-md text-xs font-bold text-white">
                {healthKpi.healthyCount || 0} / {healthKpi.totalSurveys || 0} Sehat
              </span>
            </div>
            
            <p className="mt-2 text-xs sm:text-sm text-white/85 leading-relaxed max-w-xs">
              Persentase keluarga binaan yang memenuhi indikator perilaku hidup sehat berdasarkan hasil survei lapangan.
            </p>

            {/* In-hero progress bar for % PHS */}
            <div className="mt-4 w-full bg-black/20 rounded-full h-2.5 p-0.5 backdrop-blur-xs">
              <div
                className="bg-gradient-to-r from-emerald-300 to-teal-200 h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(0, healthKpi.healthyPercentage || 0))}%` }}
              />
            </div>

            {/* Quota Progress footnote */}
            <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between text-[11px] text-white/80">
              <span>Target input {current.progress?.label?.toLowerCase() || 'periode'}:</span>
              <span className="font-bold text-white">{current.progress?.value ?? 0}% selesai</span>
            </div>
          </div>

          <div className="mt-4 pt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/kader/surveys/new')}
              className="inline-flex items-center gap-2 rounded-full bg-white text-teal-800 hover:bg-slate-50 font-bold px-5 py-2.5 text-xs sm:text-sm transition-all hover:scale-[1.02] cursor-pointer shadow-xs"
            >
              <span>+ Survei Baru</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <Compass className="w-9 h-9 text-white/30" />
          </div>
        </div>

        {/* Card 2 (lg:col-span-5): Quick Category Chips + Analytics Card */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* Row of Quick Action Chips */}
          <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
            {quickActionChips.map((chip) => {
              const IconComp = chip.icon
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => navigate(chip.path)}
                  className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3.5 flex flex-col items-center justify-center gap-1.5 ${chip.bgHover} transition-all cursor-pointer group shadow-2xs`}
                >
                  <IconComp className={`w-5 h-5 ${chip.color} group-hover:scale-110 transition-transform`} />
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 text-center truncate w-full">
                    {chip.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Analytics Highlight Card (Target & Draft Status) */}
          <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between flex-1">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Ritme Kerja Kader</h3>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Target pengisian: {targetCount}</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-200/50">
                {draftCount} Draft Aktif
              </span>
            </div>

            <div className="my-4 flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                {current.heroStats?.[0]?.value || '0 keluarga'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 text-xs font-bold">
                <TrendingUp className="w-3.5 h-3.5" />
                Selesai
              </span>
            </div>

            {/* Quick Pills Status Bar */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="rounded-xl bg-teal-50/70 dark:bg-teal-500/10 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-[#115e59] dark:text-teal-400">Selesai</div>
                <div className="text-xs sm:text-sm font-extrabold text-[#115e59] dark:text-teal-200 mt-0.5">
                  {current.heroStats?.[0]?.value?.split(' ')?.[0] || '0'}
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Draft</div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-800 dark:text-amber-200 mt-0.5">
                  {draftCount}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50/70 dark:bg-rose-500/10 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">Follow-up</div>
                <div className="text-xs sm:text-sm font-extrabold text-rose-800 dark:text-rose-200 mt-0.5">
                  {followUpCount}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3 (lg:col-span-3): Field Reminders Spotlight */}
        <div className="lg:col-span-3 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between min-h-[360px]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold border border-rose-200/60 dark:border-rose-500/20">
              <Clock className="w-3.5 h-3.5" />
              <span>Agenda & Pengingat</span>
            </div>
            
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-3">
              {current.reminders?.length || 0} Tugas Lapangan
            </h3>
            
            <div className="space-y-3 mt-3">
              {current.reminders?.slice(0, 2).map((item, idx) => (
                <div key={idx} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800 text-left">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">{item.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${statusClass(dashboardStatusTone(item.status))}`}>
                      {item.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-semibold mt-0.5">{item.time}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/kader/interventions/schedule')}
            className="w-full mt-4 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-[#115e59] dark:hover:bg-[#134e4a] text-white text-xs font-bold py-3 px-4 text-center transition-all cursor-pointer shadow-xs"
          >
            Lihat Jadwal Lengkap
          </button>
        </div>
      </div>

      {/* Bento Grid Row 2: Deep Dive Trend & Composition Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8">
        {/* Left: Status PHS per RT atau Tren Pengisian */}
        <div className="lg:col-span-7 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base sm:text-lg">
                  {chartView === 'rt' ? (rtChart.title || 'Status Perilaku Hidup Sehat per RT') : (current.trend?.title || 'Tren Kinerja Pengisian')}
                </h3>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                {chartView === 'rt'
                  ? 'Perbandingan jumlah keluarga berstatus Sehat vs Tidak Sehat di setiap RT'
                  : 'Perbandingan target berkala dengan realisasi input keluarga'}
              </p>
            </div>

            {/* Sub-view toggle (RT vs Tren) */}
            <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-slate-800 self-start sm:self-auto text-xs font-bold">
              <button
                type="button"
                onClick={() => setChartView('rt')}
                className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                  chartView === 'rt'
                    ? 'bg-[#115e59] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Grafik RT
              </button>
              <button
                type="button"
                onClick={() => setChartView('trend')}
                className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                  chartView === 'trend'
                    ? 'bg-[#115e59] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tren Kuota
              </button>
            </div>
          </div>

          <div className="h-[280px] sm:h-[320px] w-full">
            {chartView === 'rt' ? (
              rtChart.categories && rtChart.categories.length > 0 ? (
                <DashboardBarChart
                  categories={rtChart.categories}
                  series={rtChart.series}
                  colors={['#10b981', '#f43f5e']}
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-center p-6 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  <MapPin className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Belum Ada Data RT dari Survei</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs mt-1">
                    Data sebaran RT akan otomatis dimuat begitu survei keluarga binaan berhasil dikirim.
                  </p>
                </div>
              )
            ) : (
              <DashboardBarChart categories={current.trend?.categories} series={current.trend?.series} />
            )}
          </div>
        </div>

        {/* Right: Proporsi Aktivitas Donut & Status Ringkas */}
        <div className="lg:col-span-5 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                  {current.donut?.title || 'Komposisi Aktivitas'}
                </h3>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Proporsi status kuesioner kader</p>
              </div>
            </div>
            <div className="h-[210px] w-full">
              <DashboardDonutChart labels={current.donut?.labels} series={current.donut?.series} />
            </div>
          </div>

          {/* Quick Info Bar */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-around text-center text-xs">
            <div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400">{current.donut?.series?.[0] || 0}</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Terkirim</div>
            </div>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <div className="font-bold text-amber-600 dark:text-amber-400">{current.donut?.series?.[1] || 0}</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Draft</div>
            </div>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <div className="font-bold text-rose-600 dark:text-rose-400">{current.donut?.series?.[2] || 0}</div>
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Follow-up</div>
            </div>
          </div>
        </div>
      </div>

      {/* Bento Grid Row 3: Responden Sedang Berjalan (Adaptive Cards on Mobile, Bento Table on Desktop) */}
      <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 overflow-hidden shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="font-extrabold text-slate-900 dark:text-white text-base sm:text-lg">
              {current.families?.title || 'Keluarga Dalam Proses'}
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Daftar keluarga yang sedang diverifikasi, draft tertunda, atau perlu intervensi lanjutan
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/kader/surveys/history')}
            className="text-xs font-bold text-[#115e59] hover:text-[#134e4a] dark:text-teal-400 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>Semua Riwayat Survei</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mobile View: High-End Bento Cards (No Horizontal Overflow!) */}
        <div className="grid grid-cols-1 gap-3 sm:hidden">
          {current.families?.rows?.map((row, idx) => (
            <div
              key={`${row.keluarga}-${idx}`}
              className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5 transition-all hover:border-[#115e59]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-slate-900 dark:text-white text-sm truncate">
                  {row.keluarga}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusClass(dashboardStatusTone(row.status))}`}>
                  {row.status}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {row.alamat}
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {row.progress}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop View: Clean Minimalist Bento Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Kepala Keluarga</th>
                <th className="py-3 px-4">Alamat / RT RW</th>
                <th className="py-3 px-4">Progres Form</th>
                <th className="py-3 px-4 text-right">Status Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs sm:text-sm font-medium">
              {current.families?.rows?.map((row, idx) => (
                <tr key={`${row.keluarga}-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-white">{row.keluarga}</td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{row.alamat}</td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{row.progress}</td>
                  <td className="py-3.5 px-4 text-right">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusClass(dashboardStatusTone(row.status))}`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
