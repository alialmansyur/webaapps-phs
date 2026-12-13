import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Home,
  LayoutDashboard,
  Menu,
  Plus,
  Smartphone,
  Users,
  X,
} from 'lucide-react'

const FLOW_STEPS = [
  {
    step: '01',
    title: 'Kader menyurvei rumah warga',
    desc: 'Melakukan survei keluarga di desa binaan langsung saat kunjungan lewat formulir sistem SIS-PHS di ponsel.',
    icon: Smartphone,
  },
  {
    step: '02',
    title: 'Petugas Puskesmas berkunjung',
    desc: 'Petugas melakukan visitasi dan melengkapi jawaban keluarga dengan formulir yang sama.',
    icon: Users,
  },
  {
    step: '03',
    title: 'Puskesmas memantau hasil',
    desc: 'Hasil survei dari lapangan terkumpul dan dipantau progresnya per desa.',
    icon: ClipboardList,
  },
  {
    step: '04',
    title: 'Dinas Kesehatan membaca dashboard',
    desc: 'Rekap perilaku hidup sehat per wilayah tampil dalam dashboard untuk perencanaan program.',
    icon: BarChart3,
  },
]

const PUSKESMAS_POINTS = [
  'Progress survei per desa',
  'Daftar data yang perlu diverifikasi',
  'Riwayat kunjungan rumah',
]

const DINKES_POINTS = [
  'Capaian survei per Puskesmas',
  'Tren perilaku hidup sehat dari waktu ke waktu',
  'Bahan perencanaan program promosi kesehatan',
]

export default function LandingPage({ isAuthenticated = false, roleHomePath = '/kader/dashboard' }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const targetPath = isAuthenticated ? roleHomePath : '/login'
  const ctaLabel = isAuthenticated ? 'Buka Dashboard' : 'Masuk ke SIS-PHS'

  return (
    <div id="beranda" className="min-h-screen bg-white text-slate-800 antialiased">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#062a26]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#beranda" className="flex items-center gap-2.5 text-white">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#115e59] shadow-md shadow-teal-950/50">
              <Home size={18} className="text-white" />
            </span>
            <span className="text-base font-extrabold tracking-tight">SIS-PHS</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-teal-100 md:flex">
            <a href="#beranda" className="transition hover:text-white">Beranda</a>
            <a href="#alur-data" className="transition hover:text-white">Alur Data</a>
            <a href="#puskesmas" className="transition hover:text-white">Puskesmas</a>
            <a href="#dinkes" className="transition hover:text-white">Dinas Kesehatan</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to={targetPath}
              className="hidden rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#115e59] shadow-sm transition hover:bg-teal-50 md:inline-flex items-center gap-1.5"
            >
              {isAuthenticated ? (
                <>
                  <LayoutDashboard size={15} />
                  Dashboard
                </>
              ) : (
                'Masuk'
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center rounded-xl border border-white/15 p-2 text-white md:hidden"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#062a26] px-4 py-4 space-y-3 md:hidden">
            <a href="#beranda" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-teal-100">Beranda</a>
            <a href="#alur-data" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-teal-100">Alur Data</a>
            <a href="#puskesmas" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-teal-100">Puskesmas</a>
            <a href="#dinkes" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-teal-100">Dinas Kesehatan</a>
            <Link
              to={targetPath}
              className="mt-2 flex w-full items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#115e59]"
            >
              {isAuthenticated ? 'Buka Dashboard' : 'Masuk'}
            </Link>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#062a26] via-[#0a3c37] to-[#062a26] text-white">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 75% 35%, rgba(20, 184, 166, 0.24), transparent 48%), radial-gradient(circle at 20% 70%, rgba(16, 185, 129, 0.14), transparent 40%)',
          }}
        />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          {/* Hero Copy */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-500/10 px-3.5 py-1.5 text-xs font-semibold text-teal-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Sistem Informasi Survei Perilaku Hidup Sehat
            </div>

            <h1 className="mt-6 text-3xl font-black leading-[1.15] tracking-tight text-white sm:text-5xl">
              Survei perilaku hidup sehat, dari rumah warga hingga Dinas Kesehatan.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-teal-100/80 sm:text-lg">
              SIS-PHS menghubungkan kader, petugas Puskesmas, dan Dinas Kesehatan dalam satu alur survei:
              perilaku hidup sehat keluarga dicatat di rumah warga lewat ponsel, dipantau di Puskesmas, dan
              dianalisis lewat dashboard.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={targetPath}
                className="inline-flex items-center gap-2 rounded-xl bg-[#115e59] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-950/40 ring-1 ring-teal-400/30 transition hover:bg-[#134e4a]"
              >
                {ctaLabel}
                <ArrowRight size={16} />
              </Link>
              <a
                href="#alur-data"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Lihat alur data
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-6 border-t border-white/10 pt-6 text-xs font-semibold text-teal-100/80">
              <span className="inline-flex items-center gap-2">
                <Users size={14} className="text-teal-300" /> Kader
              </span>
              <span className="inline-flex items-center gap-2">
                <Building2 size={14} className="text-emerald-300" /> Puskesmas
              </span>
              <span className="inline-flex items-center gap-2">
                <Activity size={14} className="text-teal-200" /> Dinas Kesehatan
              </span>
            </div>
          </motion.div>

          {/* Hero Right Visual Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#d1fae5] via-[#ccfbf1] to-[#99f6e4] p-6 shadow-2xl">
              {/* Backdrop */}
              <div className="relative h-[300px] sm:h-[340px] rounded-2xl bg-gradient-to-b from-teal-50 via-emerald-50/70 to-slate-100 overflow-hidden p-5">
                {/* Floating "Terkirim ke Puskesmas" status pill */}
                <div className="relative z-20 flex justify-center">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-700 shadow-md">
                    <motion.span
                      animate={{ opacity: [1, 0.25, 1] }}
                      transition={{ duration: 1.4, repeat: Infinity }}
                      className="h-2 w-2 rounded-full bg-emerald-500"
                    />
                    Terkirim ke Puskesmas
                  </div>
                </div>

                {/* Left Floating Mobile Form Card */}
                <motion.div
                  animate={{ y: [-4, 4, -4] }}
                  transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-4 top-14 z-20 w-[135px] sm:w-[155px] rounded-2xl border border-teal-200/80 bg-white p-3 shadow-xl"
                >
                  <div className="text-[10px] font-black text-[#115e59]">SIS-PHS</div>
                  <div className="mt-1.5 space-y-1.5">
                    <div className="h-2.5 w-full rounded bg-slate-100" />
                    <div className="h-2.5 w-4/5 rounded bg-slate-100" />
                    <div className="flex items-center gap-1 pt-1 text-[8px] font-bold text-slate-600">
                      <span className="inline-flex h-3 w-3 items-center justify-center rounded bg-[#115e59] text-white">
                        <Check size={8} strokeWidth={3} />
                      </span>
                      Cuci tangan
                    </div>
                    <div className="flex items-center gap-1 text-[8px] font-bold text-slate-600">
                      <span className="inline-flex h-3 w-3 items-center justify-center rounded bg-[#115e59] text-white">
                        <Check size={8} strokeWidth={3} />
                      </span>
                      Bebas asap rokok
                    </div>
                    <div className="mt-2 rounded-lg bg-[#115e59] py-1 text-center text-[9px] font-bold text-white">
                      Simpan Data
                    </div>
                  </div>
                </motion.div>

                {/* Right House + Kader Illustration */}
                <svg viewBox="0 0 360 220" className="absolute bottom-0 right-0 h-[82%] w-[85%]" fill="none">
                  {/* House */}
                  <polygon points="150,78 245,30 340,78" fill="#c2410c" />
                  <rect x="165" y="78" width="160" height="115" rx="4" fill="#fef3c7" />
                  <rect x="260" y="108" width="42" height="85" rx="4" fill="#78350f" />
                  <rect x="184" y="106" width="38" height="32" rx="4" fill="#fde047" />
                  {/* Resident at doorway */}
                  <circle cx="281" cy="126" r="14" fill="#fed7aa" />
                  <rect x="267" y="144" width="28" height="44" rx="8" fill="#115e59" />
                  {/* Kader 1 */}
                  <circle cx="152" cy="122" r="17" fill="#0f766e" />
                  <circle cx="152" cy="122" r="11" fill="#fed7aa" />
                  <rect x="135" y="142" width="34" height="58" rx="10" fill="#115e59" />
                  <rect x="142" y="154" width="20" height="24" rx="4" fill="#f8fafc" />
                  {/* Kader 2 */}
                  <circle cx="204" cy="126" r="17" fill="#0d9488" />
                  <circle cx="204" cy="126" r="11" fill="#fed7aa" />
                  <rect x="187" y="146" width="34" height="54" rx="10" fill="#14b8a6" />
                  <rect x="194" y="158" width="20" height="22" rx="4" fill="#f8fafc" />
                </svg>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section: Alur Data */}
      <section id="alur-data" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#115e59]">Alur Data</div>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
              Empat peran, satu sistem
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Setiap peran melihat data yang sama sesuai tugasnya, dari kunjungan rumah sampai rekap wilayah.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FLOW_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.step}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-teal-200 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#115e59] text-white">
                      <Icon size={18} />
                    </span>
                    <span className="text-sm font-black text-slate-300">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-base font-extrabold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Section: Di Puskesmas */}
      <section id="puskesmas" className="bg-white py-20">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          {/* Left Illustration Card */}
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-100 to-teal-50 p-6 shadow-sm">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#115e59] px-3.5 py-2 text-xs font-extrabold text-white shadow">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-white text-[#115e59]">
                  <Plus size={12} strokeWidth={3} />
                </span>
                PUSKESMAS
              </div>

              <div className="mt-6 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4 flex flex-col items-center">
                  <div className="h-16 w-16 rounded-full bg-amber-100 border-4 border-white shadow flex items-center justify-center text-2xl font-black text-[#115e59]">
                    dr
                  </div>
                  <div className="mt-2 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                    Petugas Puskesmas
                  </div>
                </div>

                <div className="sm:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-extrabold text-slate-800">Monitoring Hasil Survei</span>
                    <span className="text-[10px] font-bold text-emerald-600">Terhubung</span>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {[
                      { label: 'Desa A', pct: '85%', color: 'bg-emerald-500' },
                      { label: 'Desa B', pct: '62%', color: 'bg-[#115e59]' },
                      { label: 'Desa C', pct: '94%', color: 'bg-teal-500' },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-[11px] font-bold text-slate-600">
                          <span>{row.label}</span>
                          <span>{row.pct}</span>
                        </div>
                        <div className="mt-1 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${row.color}`} style={{ width: row.pct }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Content */}
          <div className="lg:col-span-6">
            <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#115e59]">Di Puskesmas</div>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
              Pantau hasil survei dari satu layar
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Setiap hasil survei dari kader dan petugas lapangan langsung terlihat di layar Puskesmas, sehingga
              progres survei dan data yang perlu dicek mudah ditindaklanjuti.
            </p>
            <ul className="mt-6 space-y-3">
              {PUSKESMAS_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                  <CheckCircle2 size={18} className="shrink-0 text-[#115e59]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section: Di Dinas Kesehatan */}
      <section id="dinkes" className="bg-slate-50 py-20">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          {/* Left Content */}
          <div className="order-2 lg:order-1 lg:col-span-6">
            <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#115e59]">Di Dinas Kesehatan</div>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
              Dashboard wilayah untuk keputusan berbasis data
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Tim Dinas Kesehatan melihat rekap survei seluruh Puskesmas dalam satu dashboard: cakupan survei,
              tren perilaku hidup sehat, dan perbandingan antarwilayah.
            </p>
            <ul className="mt-6 space-y-3">
              {DINKES_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                  <CheckCircle2 size={18} className="shrink-0 text-[#115e59]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Illustration Card */}
          <div className="order-1 lg:order-2 lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-teal-50 to-emerald-50 p-6 shadow-sm">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#115e59] px-3.5 py-2 text-xs font-extrabold text-white shadow">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-white text-[#115e59]">
                  <Plus size={12} strokeWidth={3} />
                </span>
                DINAS KESEHATAN
              </div>

              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800">Dashboard Dinas Kesehatan</span>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold text-[#115e59]">
                    Agregat Kabupaten
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <div className="text-[11px] font-medium text-slate-500">Cakupan</div>
                    <div className="mt-0.5 text-lg font-black text-[#115e59]">91%</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2.5">
                    <div className="text-[11px] font-medium text-emerald-700">Rata-rata IKS</div>
                    <div className="mt-0.5 text-lg font-black text-emerald-700">0.84</div>
                  </div>
                  <div className="rounded-xl bg-teal-50 p-2.5">
                    <div className="text-[11px] font-medium text-[#115e59]">Puskesmas</div>
                    <div className="mt-0.5 text-lg font-black text-[#115e59]">62</div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <div className="mb-1.5 text-[11px] font-bold text-slate-600">Tren Survei PHS</div>
                  <svg viewBox="0 0 280 65" className="h-16 w-full">
                    <path
                      d="M 8 52 Q 55 44 95 34 T 185 24 T 272 10"
                      fill="none"
                      stroke="#115e59"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="272" cy="10" r="4.5" fill="#10b981" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#062a26] px-8 py-10 text-white shadow-xl sm:flex-row sm:items-center sm:px-12">
            <div>
              <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Mulai survei bersama SIS-PHS</h2>
              <p className="mt-2 text-sm text-teal-100/80">
                Masuk dengan akun yang diberikan oleh Puskesmas atau Dinas Kesehatan Anda.
              </p>
            </div>
            <Link
              to={targetPath}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-[#115e59] shadow-sm transition hover:bg-teal-50"
            >
              {ctaLabel}
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#041d1a] py-6 text-teal-200/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5 text-white">
            <span className="font-extrabold">SIS-PHS</span>
            <span className="text-teal-200/75">Sistem Informasi Survei Perilaku Hidup Sehat</span>
          </div>
          <div>&copy; {new Date().getFullYear()} Dinas Kesehatan Kabupaten Bandung</div>
        </div>
      </footer>
    </div>
  )
}
