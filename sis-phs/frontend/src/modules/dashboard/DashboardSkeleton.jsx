export function DashboardAdminSkeleton() {
  return (
    <div className="space-y-8 animate-pulse" aria-busy="true" aria-label="Memuat Dashboard Admin">
      {/* Top Header & Year Filter Controls Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {/* Status badge pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60">
            <span className="w-2 h-2 rounded-full bg-[#115e59]/40" />
            <div className="h-3 w-28 bg-slate-300 dark:bg-slate-700 rounded-md"></div>
          </div>
          {/* Main Title */}
          <div className="h-8 w-56 sm:w-72 bg-slate-200 dark:bg-slate-700 rounded-xl mt-2.5"></div>
          {/* Subtitle */}
          <div className="h-3.5 w-72 sm:w-96 bg-slate-200/80 dark:bg-slate-800 rounded-md mt-2"></div>
        </div>

        {/* Filter Pills Skeleton */}
        <div className="flex items-center gap-1.5 p-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto">
          <div className="h-7 w-16 rounded-full bg-slate-200 dark:bg-slate-700"></div>
          <div className="h-7 w-16 rounded-full bg-slate-100 dark:bg-slate-800"></div>
          <div className="h-7 w-16 rounded-full bg-slate-100 dark:bg-slate-800"></div>
        </div>
      </div>

      {/* Bento Grid Row 1: Signature Neo-SaaS Bento Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Card 1 (lg:col-span-4): Mint/Emerald Hero Card Skeleton */}
        <div className="lg:col-span-4 rounded-[2rem] bg-gradient-to-br from-slate-200 via-slate-200/80 to-slate-300/80 dark:from-slate-800 dark:via-slate-800/90 dark:to-slate-900 p-7 sm:p-8 flex flex-col justify-between min-h-[360px] border border-slate-200/80 dark:border-slate-800 relative overflow-hidden">
          <div>
            <div className="h-6 w-36 rounded-full bg-slate-300 dark:bg-slate-700/80"></div>
            <div className="h-8 w-48 rounded-xl bg-slate-300 dark:bg-slate-700 mt-4"></div>
            <div className="mt-4 flex items-baseline gap-3">
              <div className="h-12 w-28 rounded-xl bg-slate-300 dark:bg-slate-700"></div>
              <div className="h-6 w-24 rounded-full bg-slate-300/80 dark:bg-slate-700/60"></div>
            </div>
            <div className="mt-3.5 space-y-2 max-w-xs">
              <div className="h-3 w-full rounded bg-slate-300/80 dark:bg-slate-700/70"></div>
              <div className="h-3 w-4/5 rounded bg-slate-300/80 dark:bg-slate-700/70"></div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-300/60 dark:border-slate-700/60 flex items-center justify-between">
            <div className="h-10 w-36 rounded-full bg-slate-300 dark:bg-slate-700"></div>
            <div className="w-10 h-10 rounded-2xl bg-slate-300/60 dark:bg-slate-700/50"></div>
          </div>
        </div>

        {/* Card 2 (lg:col-span-5): Quick Category Chips + Analytics Card */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* Row of 5 Quick Action Chips */}
          <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 sm:p-3.5 flex flex-col items-center justify-center gap-2"
              >
                <div className="w-5 h-5 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
                <div className="h-2.5 w-10 rounded bg-slate-200 dark:bg-slate-700"></div>
              </div>
            ))}
          </div>

          {/* Analytics Highlight Card (Mutu & Backlog) */}
          <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between flex-1">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="h-5 w-32 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
                <div className="h-3 w-28 rounded bg-slate-200/80 dark:bg-slate-800 mt-1.5"></div>
              </div>
              <div className="h-6 w-24 rounded-full bg-slate-200 dark:bg-slate-800"></div>
            </div>

            <div className="my-4 flex items-baseline gap-3">
              <div className="h-9 w-24 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
              <div className="h-5 w-14 rounded-full bg-slate-200/80 dark:bg-slate-800"></div>
            </div>

            {/* Quick Pills Status Bar */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              {[1, 2, 3].map((i) => (
                <div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5 text-center">
                  <div className="h-2.5 w-10 mx-auto rounded bg-slate-200 dark:bg-slate-700"></div>
                  <div className="h-4 w-12 mx-auto rounded bg-slate-200 dark:bg-slate-700 mt-1.5"></div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Card 3 (lg:col-span-3): Team & Field Spotlight */}
        <div className="lg:col-span-3 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between min-h-[360px]">
          <div>
            <div className="h-6 w-36 rounded-full bg-slate-200 dark:bg-slate-800"></div>
            <div className="h-6 w-32 rounded-lg bg-slate-200 dark:bg-slate-700 mt-3"></div>
            <div className="space-y-1.5 mt-2">
              <div className="h-3 w-full rounded bg-slate-200/80 dark:bg-slate-800"></div>
              <div className="h-3 w-4/5 rounded bg-slate-200/80 dark:bg-slate-800"></div>
            </div>

            {/* Avatar Stack Skeleton */}
            <div className="flex items-center -space-x-2.5 my-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 ring-2 ring-white dark:ring-slate-900"
                ></div>
              ))}
            </div>
          </div>

          <div className="w-full h-11 rounded-full bg-slate-200 dark:bg-slate-800 mt-auto"></div>
        </div>
      </div>

      {/* Bento Grid Row 2: Deep Dive Trend & Mutu Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Left: Tren Survei Masuk & Tervalidasi */}
        <div className="lg:col-span-7 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
          <div className="mb-5">
            <div className="h-5 w-48 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
            <div className="h-3 w-64 rounded bg-slate-200/80 dark:bg-slate-800 mt-1.5"></div>
          </div>

          {/* Chart Columns Skeleton */}
          <div className="h-[320px] w-full bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl p-6 flex items-end justify-between gap-3">
            {[45, 65, 80, 55, 90, 70, 85].map((height, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <div
                  className="w-full max-w-[36px] rounded-t-xl bg-slate-200 dark:bg-slate-800"
                  style={{ height: `${height}%` }}
                ></div>
                <div className="h-2.5 w-6 rounded bg-slate-200 dark:bg-slate-800"></div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Proporsi Donut Chart & SLA Mutu */}
        <div className="lg:col-span-5 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="mb-3">
              <div className="h-5 w-36 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
              <div className="h-3 w-40 rounded bg-slate-200/80 dark:bg-slate-800 mt-1.5"></div>
            </div>

            {/* Donut Chart Skeleton */}
            <div className="h-[210px] w-full flex items-center justify-center">
              <div className="w-36 h-36 rounded-full border-[18px] border-slate-200 dark:border-slate-800"></div>
            </div>
          </div>

          {/* SLA Progress List Skeleton */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-700"></div>
                  <div className="h-3.5 w-12 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800"></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bento Grid Row 3: Priority Areas (Wilayah Prioritas Table) */}
      <div className="rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <div className="h-5 w-40 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
            <div className="h-3 w-64 rounded bg-slate-200/80 dark:bg-slate-800 mt-1.5"></div>
          </div>
          <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800"></div>
        </div>

        <div className="overflow-x-auto">
          <div className="w-full min-w-[640px]">
            {/* Table Header */}
            <div className="grid grid-cols-5 py-3 px-4 border-b border-slate-100 dark:border-slate-800 gap-4">
              <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800"></div>
              <div className="h-3 w-14 rounded bg-slate-200 dark:bg-slate-800"></div>
              <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800"></div>
              <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800"></div>
              <div className="h-3 w-14 rounded bg-slate-200 dark:bg-slate-800 ml-auto"></div>
            </div>
            {/* Table Rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="grid grid-cols-5 py-3.5 px-4 items-center gap-4">
                  <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-700"></div>
                  <div className="h-3.5 w-16 rounded bg-slate-200 dark:bg-slate-800"></div>
                  <div className="h-3.5 w-16 rounded bg-slate-200 dark:bg-slate-800"></div>
                  <div className="h-4 w-12 rounded bg-slate-200 dark:bg-slate-700"></div>
                  <div className="h-6 w-20 rounded-full bg-slate-200 dark:bg-slate-800 ml-auto"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function DashboardGenericSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat Dashboard">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div className="space-y-3">
          <div className="h-8 w-48 sm:w-64 bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
          <div className="h-4 w-72 sm:w-96 bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
        </div>
        <div className="h-10 w-32 sm:w-40 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
      </div>

      {/* Metric Cards Skeleton */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700 rounded mb-4"></div>
            <div className="h-8 w-16 bg-slate-200 dark:bg-slate-700 rounded"></div>
          </div>
        ))}
      </div>

      {/* Two Columns Layout Skeleton */}
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-4 space-y-2">
            <div className="h-5 w-48 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 w-64 bg-slate-200 dark:bg-slate-700 rounded"></div>
          </div>
          <div className="h-[280px] w-full bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-4 space-y-2">
            <div className="h-5 w-40 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 w-56 bg-slate-200 dark:bg-slate-700 rounded"></div>
          </div>
          <div className="space-y-3 mt-6">
             {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 w-full bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800"></div>
             ))}
          </div>
        </div>
      </div>

      {/* Table Skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-6 space-y-2">
          <div className="h-5 w-48 bg-slate-200 dark:bg-slate-700 rounded"></div>
          <div className="h-3 w-64 bg-slate-200 dark:bg-slate-700 rounded"></div>
        </div>
        <div className="space-y-3">
           <div className="h-10 w-full bg-slate-100 dark:bg-slate-800/80 rounded-lg"></div>
           {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-14 w-full bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-100 dark:border-slate-800"></div>
           ))}
        </div>
      </div>
    </div>
  )
}

export default function DashboardSkeleton({ variant = 'admin' }) {
  if (variant === 'generic') {
    return <DashboardGenericSkeleton />
  }
  return <DashboardAdminSkeleton />
}
