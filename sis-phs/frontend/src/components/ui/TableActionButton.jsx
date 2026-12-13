export function TableActionButton({
  icon,
  label,
  onClick,
  tone = 'default',
  disabled = false,
}) {
  const tones = {
    default: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
    primary: 'border-teal-200/80 bg-white text-[#115e59] hover:bg-teal-50 hover:border-[#115e59]/40 dark:border-teal-900/50 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-[#115e59]/20',
    success: 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 dark:border-emerald-900/50 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-emerald-500/10',
    warning: 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50 hover:border-amber-300 dark:border-amber-900/50 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-amber-500/10',
    danger: 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50 hover:border-rose-300 dark:border-rose-900/50 dark:bg-slate-800 dark:text-rose-300 dark:hover:bg-rose-500/10',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border font-bold shadow-2xs transition-all active:scale-90 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone] || tones.default}`}
    >
      {icon}
    </button>
  )
}
