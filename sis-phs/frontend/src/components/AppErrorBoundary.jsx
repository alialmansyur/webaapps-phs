import { Component } from 'react'
import { clearChunkRecoveryGuard, isChunkLoadError } from '../utils/lazyWithRetry'

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '', isChunkError: false }
  }

  static getDerivedStateFromError(error) {
    const chunkError = isChunkLoadError(error)
    return {
      hasError: true,
      isChunkError: chunkError,
      message: error?.message || 'Terjadi kesalahan saat membuka halaman.',
    }
  }

  componentDidCatch(error) {
    console.error('AppErrorBoundary caught error:', error)
  }

  handleReload = () => {
    clearChunkRecoveryGuard()
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      const displayTitle = this.state.isChunkError
        ? 'Pembaruan halaman diperlukan'
        : 'Halaman gagal dimuat'
      const displayDescription = this.state.isChunkError
        ? 'Versi terbaru aplikasi telah tersedia atau koneksi internet Anda sempat terputus. Muat ulang halaman untuk melanjutkan.'
        : this.state.message

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 dark:bg-slate-900">
          <div className="w-full max-w-lg rounded-[2rem] border border-rose-200 bg-white p-8 text-center shadow-sm dark:border-rose-900/40 dark:bg-slate-800">
            <div className="text-sm font-bold uppercase tracking-[0.25em] text-rose-500">UI Error</div>
            <h1 className="mt-3 text-2xl font-black text-slate-900 dark:text-white">{displayTitle}</h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{displayDescription}</p>
            {this.state.isChunkError && this.state.message ? (
              <details className="mt-4 rounded-xl bg-slate-50 px-4 py-2 text-left text-xs text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <summary className="cursor-pointer font-medium">Detail teknis</summary>
                <p className="mt-2 break-all font-mono">{this.state.message}</p>
              </details>
            ) : null}
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="rounded-2xl bg-[#115e59] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#134e4a] cursor-pointer"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="rounded-2xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Kembali
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
