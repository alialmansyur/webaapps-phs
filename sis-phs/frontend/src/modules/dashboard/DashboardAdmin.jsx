import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  HeartPulse,
  FileText,
  Database,
  TrendingUp,
  Users,
  ShieldCheck,
  Activity,
  Layers,
  ChevronRight,
  ClipboardCheck,
  AlertCircle
} from 'lucide-react'
import { DashboardBarChart, DashboardDonutChart, ProgressLine, statusClass } from './DashboardToolkit'
import { dashboardStatusTone } from './roleDashboardLayouts'
import { getDashboardData } from '../../services/api'
import { getCurrentRole } from '../../services/auth'
import DashboardSkeleton from './DashboardSkeleton'

export default function DashboardAdmin() {
  const navigate = useNavigate()
  const role = getCurrentRole()
  const [filter, setFilter] = useState('')
  const [dashboardData, setDashboardData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getDashboardData('admin', filter)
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
        console.error('Failed to load dashboard:', err)
        setLoading(false)
      })
  }, [filter])

  if (loading || !dashboardData) {
    return <DashboardSkeleton variant="admin" />
  }

  const current = dashboardData.data
  const filters = dashboardData.filters || []
  const selectedFilter = dashboardData.selectedFilter || filter || filters?.[0]?.value || ''

  const healthKpi = current.healthKpi || {
    totalSurveys: 0,
    healthyCount: 0,
    unhealthyCount: 0,
    healthyPercentage: 0,
    unhealthyPercentage: 0,
  }

  const getCard = (query) =>
    current.cards?.find((c) => c.label.toLowerCase().includes(query.toLowerCase())) || { value: '-' }

  const iksVal = getCard('iks').value
  const surveiVal = getCard('survei').value
  const kaderVal = getCard('kader').value
  const backlogVal = getCard('backlog').value
  const puskesmasVal = getCard('puskesmas').value

  const quickChips = [
    {
      label: 'Database',
      icon: Database,
      path: role === 'puskesmas' ? '/puskesmas/surveys/database' : '/admin/surveys/database',
      color: 'text-[#115e59] dark:text-teal-400',
    },
    {
      label: 'Wilayah',
      icon: MapPin,
      path: '/admin/master/regions',
      color: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Intervensi',
      icon: HeartPulse,
      path: role === 'puskesmas' ? '/puskesmas/interventions' : '/admin/surveys/interventions',
      color: 'text-rose-600 dark:text-rose-400',
    },
    {
      label: role === 'puskesmas' ? 'Laporan Desa' : (role === 'dinkes' ? 'Agregat' : 'Laporan IKS'),
      icon: FileText,
      path: role === 'puskesmas' ? '/puskesmas/reports/desa' : (role === 'dinkes' ? '/dinkes/reports/aggregate' : '/admin/reports/iks-wilayah'),
      color: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      label: role === 'admin' ? 'Master Data' : 'Periode & Target',
      icon: Database,
      path: role === 'admin' ? '/admin/master/questions' : '/admin/settings/periods',
      color: 'text-emerald-600 dark:text-emerald-400',
    },
  ]

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Header & Year Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-500/10 border border-teal-200/60 dark:border-teal-500/20 text-[#115e59] dark:text-teal-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[#115e59] animate-pulse" />
            <span>Sistem Operasional Normal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mt-2">
            Dashboard Utama
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Monitoring terintegrasi capaian survei, kontrol mutu validasi, dan prioritas wilayah.
          </p>
        </div>

        {/* Filter Pills */}
        {filters.length > 0 && (
          <div className="flex items-center gap-1.5 p-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto">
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
              {role === 'puskesmas' ? 'Survei berhasil dihimpun dari seluruh kader' : 'Total survei terdata di sistem'}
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
              Keluarga memenuhi standar perilaku hidup sehat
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
              Keluarga sasaran intervensi & pembinaan
            </p>
          </div>
          <div className="w-13 h-13 rounded-2xl bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 flex-shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Bento Grid Row 1: Signature Neo-SaaS Bento Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Card 1 (lg:col-span-4): Mint/Emerald Hero Card */}
        <div className="lg:col-span-4 rounded-[2rem] bg-gradient-to-br from-emerald-500 via-[#115e59] to-cyan-800 text-white p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden min-h-[360px]">
          {/* Subtle Ambient Background circles */}
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-10 w-44 h-44 rounded-full bg-black/10 blur-xl pointer-events-none" />

          <div>
            <div className="inline-block px-3.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-black uppercase tracking-wider text-white">
              Sistem Informasi Survei Perilaku Hidup Sehat
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight mt-4 text-white">
              Perilaku Hidup Sehat
            </h2>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-black tracking-tight">
                {healthKpi && healthKpi.totalSurveys > 0
                  ? `${healthKpi.healthyPercentage}%`
                  : (iksVal && iksVal !== '-'
                      ? (iksVal.includes('%') ? iksVal : `${(parseFloat(iksVal) > 1 ? parseFloat(iksVal) : parseFloat(iksVal) * 100).toFixed(1)}%`)
                      : '0.0%')}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/25 backdrop-blur-md text-xs font-bold text-white">
                % Capaian Sehat
              </span>
            </div>
            <p className="mt-3 text-xs sm:text-sm text-white/80 leading-relaxed max-w-xs">
              {role === 'puskesmas'
                ? 'Rerata capaian keluarga sehat dari survei yang telah dihimpun seluruh kader puskesmas.'
                : 'Rerata capaian target pengisian kader masih on-track dengan rasio verifikasi stabil.'}
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(role === 'puskesmas' ? '/puskesmas/surveys/database' : '/admin/surveys/database')}
              className="inline-flex items-center gap-2 rounded-full bg-white text-teal-800 hover:bg-slate-50 font-bold px-5 py-2.5 text-xs sm:text-sm transition-all hover:scale-[1.02] cursor-pointer"
            >
              <span>Database Survei</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <ShieldCheck className="w-10 h-10 text-white/30" />
          </div>
        </div>

        {/* Card 2 (lg:col-span-5): Quick Category Chips + Analytics Card */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* Row of Quick Action Chips */}
          <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
            {quickChips.map((chip) => {
              const IconComp = chip.icon
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => navigate(chip.path)}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 sm:p-3.5 flex flex-col items-center justify-center gap-1.5 hover:border-[#115e59] transition-all cursor-pointer group"
                >
                  <IconComp className={`w-5 h-5 ${chip.color} group-hover:scale-110 transition-transform`} />
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 text-center truncate w-full">
                    {chip.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Analytics Highlight Card (Mutu & Backlog) */}
          <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between flex-1">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Survei Terdata</h3>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Akumulasi wilayah aktif</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-200/50">
                {backlogVal} Backlog
              </span>
            </div>

            <div className="my-4 flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                {surveiVal}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 text-xs font-bold">
                <TrendingUp className="w-3 h-3" />
                +12.4%
              </span>
            </div>

            {/* Quick Pills Status Bar */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="rounded-xl bg-teal-50/70 dark:bg-teal-500/10 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-[#115e59] dark:text-teal-400">Valid</div>
                <div className="text-xs sm:text-sm font-extrabold text-[#115e59] dark:text-teal-200 mt-0.5">68%</div>
              </div>
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Revisi</div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-800 dark:text-amber-200 mt-0.5">22%</div>
              </div>
              <div className="rounded-xl bg-slate-100/70 dark:bg-slate-800/60 p-2.5 text-center">
                <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">Pending</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200 mt-0.5">10%</div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3 (lg:col-span-3): Team & Field Spotlight */}
        <div className="lg:col-span-3 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between min-h-[360px]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold border border-rose-200/60 dark:border-rose-500/20">
              <span>🔥 Performa Lapangan</span>
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white mt-3">
              {kaderVal} Kader Aktif
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {role === 'puskesmas'
                ? 'Kader aktif terdata di wilayah binaan Puskesmas Anda.'
                : `${puskesmasVal} Puskesmas on-track dalam distribusi penugasan dan verifikasi keluarga.`}
            </p>

            {/* Avatar Stack */}
            <div className="flex items-center -space-x-2.5 my-4">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#115e59] to-[#0f766e] text-white font-black text-xs flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-2xs">
                KD
              </div>
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-sky-500 to-blue-500 text-white font-black text-xs flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                PS
              </div>
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 text-white font-black text-xs flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                DK
              </div>
              <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[10px] flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                +1.8k
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(role === 'puskesmas' ? '/puskesmas/interventions' : (role === 'dinkes' ? '/dinkes/reports/rankings' : '/admin/surveys/interventions'))}
            className="w-full rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-[#115e59] dark:hover:bg-[#134e4a] text-white text-xs font-bold py-3 px-4 text-center transition-all cursor-pointer"
          >
            {role === 'puskesmas' ? 'Pantau Intervensi' : (role === 'dinkes' ? 'Ranking Puskesmas' : 'Monitoring Wilayah')}
          </button>
        </div>
      </div>

      {/* Bento Grid Row 2: Deep Dive Trend & Mutu Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Left: Tren Survei Masuk & Tervalidasi */}
        <div className="lg:col-span-7 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-base sm:text-lg">
                {current.trend?.title || 'Tren Akumulasi Survei'}
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Perbandingan form masuk dengan hasil verifikasi bulanan
              </p>
            </div>
          </div>
          <div className="h-[320px] w-full">
            <DashboardBarChart categories={current.trend?.categories} series={current.trend?.series} />
          </div>
        </div>

        {/* Right: Proporsi Donut Chart & SLA Mutu */}
        <div className="lg:col-span-5 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                  {current.donut?.title || 'Proporsi Status'}
                </h3>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Komposisi mutu validasi</p>
              </div>
            </div>
            <div className="h-[210px] w-full">
              <DashboardDonutChart labels={current.donut?.labels} series={current.donut?.series} />
            </div>
          </div>

          {/* Compact SLA Progress List */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            {current.supporting?.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{item.label}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusClass(dashboardStatusTone(item.status))}`}>
                    {item.value}
                  </span>
                </div>
                <ProgressLine value={item.progress} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bento Grid Row 3: Priority Areas (Wilayah Prioritas) */}
      <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="font-extrabold text-slate-900 dark:text-white text-base sm:text-lg">
              {current.regions?.title || 'Wilayah Prioritas'}
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Cakupan target dan status realisasi survei per kecamatan
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/master/regions')}
            className="text-xs font-bold text-[#115e59] hover:text-[#134e4a] dark:text-teal-400 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>Semua Wilayah</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Wilayah</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Realisasi</th>
                <th className="py-3 px-4">Coverage</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs sm:text-sm font-medium">
              {current.regions?.rows?.map((row) => (
                <tr key={row.area} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-white">{row.area}</td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{row.target}</td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{row.realisasi}</td>
                  <td className="py-3.5 px-4 font-bold text-[#115e59] dark:text-teal-400">{row.coverage}</td>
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
