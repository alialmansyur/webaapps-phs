import { motion } from 'framer-motion'
import { Check, Plus } from 'lucide-react'

const STARS = [
  { top: '8%', left: '12%', size: 2.5, delay: 0 },
  { top: '14%', left: '34%', size: 2, delay: 0.7 },
  { top: '10%', left: '58%', size: 3, delay: 1.4 },
  { top: '18%', left: '82%', size: 2, delay: 0.3 },
  { top: '26%', left: '22%', size: 2, delay: 1.1 },
  { top: '22%', left: '68%', size: 2.5, delay: 1.8 },
  { top: '32%', left: '90%', size: 2, delay: 0.5 },
  { top: '42%', left: '8%', size: 2, delay: 1.2 },
  { top: '55%', left: '92%', size: 2.5, delay: 0.9 },
  { top: '72%', left: '14%', size: 2, delay: 1.6 },
  { top: '80%', left: '78%', size: 2.5, delay: 0.4 },
  { top: '88%', left: '44%', size: 2, delay: 1.3 },
]

export function IsometricSisPhsScene() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#041513] via-[#092e2a] to-[#115e59] select-none">
      {/* Radial ambient glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 58% 55%, rgba(45, 212, 191, 0.2), transparent 52%), radial-gradient(circle at 22% 45%, rgba(16, 185, 129, 0.16), transparent 45%)',
        }}
      />

      {/* Twinkling stars */}
      {STARS.map((star, idx) => (
        <motion.span
          key={idx}
          className="pointer-events-none absolute rounded-full bg-teal-200"
          style={{
            top: star.top,
            left: star.left,
            width: `${star.size}px`,
            height: `${star.size}px`,
          }}
          animate={{ opacity: [0.2, 1, 0.2], scale: [0.85, 1.3, 0.85] }}
          transition={{ duration: 2.6 + (idx % 3) * 0.7, repeat: Infinity, delay: star.delay, ease: 'easeInOut' }}
        />
      ))}

      {/* Main Isometric Composition */}
      <div className="relative z-10 flex h-full w-full items-center justify-center px-6 py-10">
        <div className="relative w-full max-w-[780px] aspect-[16/10]">
          {/* Isometric SVG Base Grid, Buildings, Houses, Kader & Data Pulses */}
          <svg
            viewBox="0 0 800 500"
            className="h-full w-full drop-shadow-[0_24px_48px_rgba(2,18,16,0.7)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="isoPlatformTop" x1="200" y1="150" x2="640" y2="430" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#115e59" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#08332f" stopOpacity="0.96" />
              </linearGradient>
              <linearGradient id="isoPlatformSideL" x1="180" y1="310" x2="460" y2="465" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0f4c46" />
                <stop offset="100%" stopColor="#052421" />
              </linearGradient>
              <linearGradient id="isoPlatformSideR" x1="460" y1="465" x2="735" y2="310" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0a3833" />
                <stop offset="100%" stopColor="#031917" />
              </linearGradient>
              <linearGradient id="dinkesWallL" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f1f5f9" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
              <linearGradient id="dinkesWallR" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
            </defs>

            {/* Isometric Platform Base */}
            <polygon points="460,150 730,305 460,460 190,305" fill="url(#isoPlatformTop)" stroke="#2dd4bf" strokeOpacity="0.6" strokeWidth="1.5" />
            <polygon points="190,305 460,460 460,478 190,323" fill="url(#isoPlatformSideL)" stroke="#14b8a6" strokeOpacity="0.45" />
            <polygon points="460,460 730,305 730,323 460,478" fill="url(#isoPlatformSideR)" stroke="#0f766e" strokeOpacity="0.45" />

            {/* Subtle Isometric Grid Lines */}
            {[1, 2, 3, 4, 5].map((i) => {
              const t = i / 6
              const x1 = 460 - 270 * t
              const y1 = 150 + 155 * t
              const x2 = 730 - 270 * t
              const y2 = 305 + 155 * t
              const x3 = 460 + 270 * t
              const y3 = 150 + 155 * t
              const x4 = 190 + 270 * t
              const y4 = 305 + 155 * t
              return (
                <g key={i} stroke="#5eead4" strokeOpacity="0.2" strokeWidth="1">
                  <line x1={x1} y1={y1} x2={x2} y2={y2} />
                  <line x1={x3} y1={y3} x2={x4} y2={y4} />
                </g>
              )
            })}

            {/* Glowing Data Flow Paths on Grid */}
            <path
              d="M 170 250 Q 250 265 320 315 L 405 365 L 510 305"
              stroke="#2dd4bf"
              strokeWidth="2"
              strokeDasharray="5 5"
              strokeOpacity="0.75"
            />
            <path
              d="M 390 355 L 455 392 L 560 330"
              stroke="#34d399"
              strokeWidth="2"
              strokeOpacity="0.7"
            />

            {/* Animated Data Pulse Dots along Grid */}
            <motion.circle
              r="4.5"
              fill="#5eead4"
              animate={{
                cx: [175, 320, 405, 510],
                cy: [252, 315, 365, 305],
                opacity: [0, 1, 1, 0],
              }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'linear' }}
            />
            <motion.circle
              r="4"
              fill="#34d399"
              animate={{
                cx: [390, 455, 560],
                cy: [355, 392, 330],
                opacity: [0, 1, 0],
              }}
              transition={{ duration: 2.6, repeat: Infinity, delay: 1.1, ease: 'linear' }}
            />

            {/* Puskesmas Building (Back-Left) */}
            <g transform="translate(365, 160)">
              <polygon points="0,35 55,5 110,35 55,65" fill="#0f766e" stroke="#5eead4" strokeOpacity="0.45" />
              <polygon points="0,35 55,65 55,112 0,82" fill="#f8fafc" />
              <polygon points="55,65 110,35 110,82 55,112" fill="#cbd5e1" />
              {/* Puskesmas Sign */}
              <polygon points="8,43 48,65 48,79 8,57" fill="#042f2e" />
              <text x="14" y="59" fill="#f8fafc" fontSize="6.5" fontWeight="bold" transform="skewY(26)">
                + PUSKESMAS
              </text>
              {/* Blinking windows */}
              <motion.polygon
                points="10,67 20,73 20,83 10,77"
                fill="#fde047"
                animate={{ opacity: [0.55, 1, 0.55] }}
                transition={{ duration: 2.2, repeat: Infinity }}
              />
              <motion.polygon
                points="26,76 36,82 36,92 26,86"
                fill="#fde047"
                animate={{ opacity: [1, 0.45, 1] }}
                transition={{ duration: 2.5, repeat: Infinity }}
              />
            </g>

            {/* Dinas Kesehatan Building (Back-Right) */}
            <g transform="translate(505, 155)">
              <polygon points="0,30 52,2 104,30 52,58" fill="#115e59" stroke="#5eead4" strokeOpacity="0.5" />
              <polygon points="0,30 52,58 52,170 0,142" fill="url(#dinkesWallL)" />
              <polygon points="52,58 104,30 104,142 52,170" fill="url(#dinkesWallR)" />
              {/* Sign */}
              <polygon points="6,42 46,64 46,78 6,56" fill="#042f2e" />
              <text x="10" y="57" fill="#f8fafc" fontSize="5.5" fontWeight="bold" transform="skewY(26)">
                DINAS KESEHATAN
              </text>
              {/* Blinking tower windows */}
              {[0, 1, 2].map((row) =>
                [0, 1].map((col) => (
                  <motion.rect
                    key={`${row}-${col}`}
                    x={12 + col * 16}
                    y={72 + row * 20}
                    width="9"
                    height="10"
                    rx="1.5"
                    fill="#fde047"
                    transform="skewY(26)"
                    animate={{ opacity: [0.45, 1, 0.45] }}
                    transition={{ duration: 1.8 + row * 0.4 + col * 0.3, repeat: Infinity }}
                  />
                ))
              )}
            </g>

            {/* House 1 (Left Foreground) */}
            <g transform="translate(260, 265)">
              <polygon points="0,32 40,10 80,32 40,54" fill="#ea580c" />
              <polygon points="0,32 40,54 40,94 0,72" fill="#fef3c7" />
              <polygon points="40,54 80,32 80,72 40,94" fill="#fde68a" />
              <motion.polygon
                points="12,50 24,57 24,69 12,62"
                fill="#f59e0b"
                animate={{ opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 2.1, repeat: Infinity }}
              />
            </g>

            {/* House 2 (Bottom Foreground) */}
            <g transform="translate(360, 340)">
              <polygon points="0,28 36,8 72,28 36,48" fill="#dc2626" />
              <polygon points="0,28 36,48 36,84 0,64" fill="#fef3c7" />
              <polygon points="36,48 72,28 72,64 36,84" fill="#fde68a" />
              <motion.polygon
                points="11,45 21,51 21,62 11,56"
                fill="#fbbf24"
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ duration: 2.4, repeat: Infinity }}
              />
            </g>

            {/* Isometric Trees */}
            {[
              { x: 245, y: 345 },
              { x: 350, y: 235 },
              { x: 485, y: 405 },
            ].map((tree, idx) => (
              <g key={idx} transform={`translate(${tree.x}, ${tree.y})`}>
                <rect x="-2" y="10" width="4" height="12" fill="#78350f" />
                <circle cx="0" cy="6" r="10" fill="#10b981" />
                <circle cx="-3" cy="3" r="6" fill="#34d399" fillOpacity="0.65" />
              </g>
            ))}

            {/* Kader & Resident Figures */}
            <g transform="translate(345, 315)">
              <circle cx="0" cy="0" r="6" fill="#0f766e" />
              <circle cx="0" cy="0" r="4" fill="#fed7aa" />
              <rect x="-5" y="7" width="10" height="15" rx="3" fill="#0d9488" />
            </g>
            <g transform="translate(362, 305)">
              <circle cx="0" cy="0" r="6" fill="#115e59" />
              <circle cx="0" cy="0" r="4" fill="#fed7aa" />
              <rect x="-5" y="7" width="10" height="15" rx="3" fill="#14b8a6" />
            </g>
          </svg>

          {/* Floating Left Smartphone Card (SIS-PHS Form) */}
          <motion.div
            animate={{ y: [-6, 6, -6] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute left-0 top-[18%] w-[165px] sm:w-[190px] rounded-2xl border border-teal-300/35 bg-white/95 p-3 shadow-2xl shadow-teal-950/60 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <div className="text-[11px] font-black tracking-tight text-[#115e59]">SIS-PHS</div>
                <div className="text-[8px] font-medium text-slate-400">Survei Perilaku Hidup Sehat</div>
              </div>
              <motion.span
                animate={{ opacity: [1, 0.25, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="h-2 w-2 rounded-full bg-emerald-500"
              />
            </div>

            <div className="mt-2.5 space-y-1.5">
              <div className="h-4 rounded-md bg-slate-100 px-2 flex items-center text-[8px] font-semibold text-slate-500">
                Nama Kepala Keluarga
              </div>
              <div className="h-4 rounded-md bg-slate-100 px-2 flex items-center text-[8px] font-semibold text-slate-500">
                NIK &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;
              </div>
              <div className="pt-1 space-y-1">
                {['Cuci tangan pakai sabun', 'Tidak merokok di rumah', 'Aktivitas fisik rutin'].map((item, idx) => (
                  <div key={item} className="flex items-center gap-1.5 text-[8px] font-semibold text-slate-700">
                    <motion.span
                      animate={idx === 2 ? { scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] } : undefined}
                      transition={{ duration: 2, repeat: Infinity }}
                      className={`inline-flex h-3 w-3 items-center justify-center rounded ${
                        idx < 2 ? 'bg-[#115e59] text-white' : 'border border-teal-500/60 bg-teal-50 text-teal-700'
                      }`}
                    >
                      <Check size={8} strokeWidth={3} />
                    </motion.span>
                    <span className="truncate">{item}</span>
                  </div>
                ))}
              </div>
              <motion.div
                animate={{ opacity: [0.9, 1, 0.9] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="mt-2 rounded-lg bg-[#115e59] py-1.5 text-center text-[9px] font-bold text-white shadow-sm"
              >
                Simpan Data
              </motion.div>
            </div>
          </motion.div>

          {/* Floating Monitoring Puskesmas Panel */}
          <motion.div
            animate={{ y: [4, -5, 4] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute left-[43%] top-[28%] w-[160px] sm:w-[185px] rounded-2xl border border-teal-300/35 bg-white/95 p-3 shadow-2xl shadow-slate-950/60 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#115e59] text-white">
                  <Plus size={10} strokeWidth={3} />
                </span>
                <span className="text-[10px] font-extrabold text-slate-800">Monitoring Puskesmas</span>
              </div>
              <motion.span
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity }}
                className="h-1.5 w-1.5 rounded-full bg-teal-500"
              />
            </div>

            <div className="mt-2 space-y-1.5">
              {[
                { name: 'Desa A', pct: '86%', badge: 'Selesai', tone: 'bg-emerald-100 text-emerald-700' },
                { name: 'Desa B', pct: '64%', badge: 'Proses', tone: 'bg-amber-100 text-amber-700' },
                { name: 'Desa C', pct: '92%', badge: 'Selesai', tone: 'bg-emerald-100 text-emerald-700' },
              ].map((row, idx) => (
                <div key={row.name} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[8px] font-bold text-slate-600">
                    <span>{row.name}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[7px] ${row.tone}`}>{row.badge}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#115e59] to-[#10b981]"
                      initial={{ width: '25%' }}
                      animate={{ width: [row.pct, '96%', row.pct] }}
                      transition={{ duration: 4 + idx, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Floating Dashboard Dinas Kesehatan Panel */}
          <motion.div
            animate={{ y: [-5, 5, -5] }}
            transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute right-0 top-[20%] w-[170px] sm:w-[200px] rounded-2xl border border-teal-300/35 bg-white/95 p-3 shadow-2xl shadow-slate-950/60 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
              <span className="text-[10px] font-extrabold text-[#115e59]">Dashboard Dinkes</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[7px] font-bold text-emerald-700">
                <motion.span
                  animate={{ opacity: [1, 0.2, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                />
                Live
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1 text-center">
              <div className="rounded-lg bg-teal-50 p-1">
                <div className="text-[7px] text-slate-500">Cakupan</div>
                <div className="text-[10px] font-black text-[#115e59]">91%</div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-1">
                <div className="text-[7px] text-slate-500">Sehat</div>
                <div className="text-[10px] font-black text-emerald-700">0.84</div>
              </div>
              <div className="rounded-lg bg-amber-50 p-1">
                <div className="text-[7px] text-slate-500">Faskes</div>
                <div className="text-[10px] font-black text-amber-700">62</div>
              </div>
            </div>

            {/* Animated Sparkline */}
            <div className="mt-2 rounded-lg bg-slate-50 p-1.5">
              <div className="mb-1 text-[7px] font-bold text-slate-500">Tren Survei PHS</div>
              <svg viewBox="0 0 140 36" className="h-8 w-full">
                <motion.path
                  d="M 4 28 Q 28 24 48 18 T 92 14 T 136 6"
                  fill="none"
                  stroke="#115e59"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0.3 }}
                  animate={{ pathLength: [0.4, 1, 0.4] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                />
                <motion.circle
                  cx="136"
                  cy="6"
                  r="3.5"
                  fill="#10b981"
                  animate={{ scale: [1, 1.5, 1], opacity: [1, 0.5, 1] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                />
              </svg>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Bottom subtle status caption */}
      <div className="pointer-events-none absolute bottom-6 left-8 right-8 z-20 flex items-center justify-between text-xs text-teal-100/85">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-slate-950/45 px-3.5 py-1.5 backdrop-blur-md">
          <motion.span
            animate={{ opacity: [1, 0.25, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className="h-2 w-2 rounded-full bg-emerald-400"
          />
          <span className="font-semibold tracking-wide">Ekosistem Digital Kader &bull; Puskesmas &bull; Dinas Kesehatan</span>
        </div>
        <span className="hidden xl:inline font-medium text-teal-200/75">SIS-PHS Real-Time Sync</span>
      </div>
    </div>
  )
}
