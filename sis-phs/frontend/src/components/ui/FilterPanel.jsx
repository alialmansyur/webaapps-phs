import { Children } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'

export function FilterPanel({
  title = 'Filter Data',
  description,
  isOpen = false,
  onToggle,
  onReset,
  onApply,
  children,
  summary,
  columns,
}) {
  const childCount = Children.count(children)
  const activeColumns = columns || childCount || 4

  const layoutMap = {
    3: {
      gridClassName: 'grid grid-cols-1 gap-4 bg-white px-4 py-5 dark:bg-slate-800 md:grid-cols-2 xl:grid-cols-12 sm:px-6',
      itemClassName: 'xl:col-span-4',
    },
    4: {
      gridClassName: 'grid grid-cols-1 gap-4 bg-white px-4 py-5 dark:bg-slate-800 md:grid-cols-2 xl:grid-cols-4 sm:px-6',
      itemClassName: '',
    },
    5: {
      gridClassName: 'grid grid-cols-1 gap-4 bg-white px-4 py-5 dark:bg-slate-800 md:grid-cols-2 xl:grid-cols-10 sm:px-6',
      itemClassName: 'xl:col-span-2',
    },
    6: {
      gridClassName: 'grid grid-cols-1 gap-4 bg-white px-4 py-5 dark:bg-slate-800 md:grid-cols-2 xl:grid-cols-12 sm:px-6',
      itemClassName: 'xl:col-span-2',
    },
  }

  const layout = layoutMap[activeColumns] || layoutMap[4]

  return (
    <div className="border-b border-slate-200 dark:border-slate-700">
      <div className="px-4 sm:px-6 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between bg-slate-50/80 dark:bg-slate-900/40">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={16} className="text-[#115e59] dark:text-teal-400" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
          </div>
          {description ? <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{description}</p> : null}
          {summary ? <p className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-400">{summary}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={onToggle}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-xs transition-all active:scale-95 cursor-pointer"
          >
            {isOpen ? 'Sembunyikan Filter' : 'Tampilkan Filter'}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-xs transition-all active:scale-95 cursor-pointer"
          >
            <X size={14} />
            Reset
          </button>
          {onApply && (
            <button
              type="button"
              onClick={onApply}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#115e59] text-sm font-bold text-white shadow-xs hover:bg-[#134e4a] transition-all active:scale-95 cursor-pointer"
            >
              Terapkan Filter
            </button>
          )}
        </div>
      </div>

      {isOpen ? (
        <div className={layout.gridClassName}>
          {Children.map(children, (child, index) => (
            <div key={index} className={layout.itemClassName}>
              {child}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
