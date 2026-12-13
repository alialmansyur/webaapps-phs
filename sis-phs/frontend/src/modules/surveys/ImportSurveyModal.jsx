import { useState, useRef } from 'react'
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  X,
  FileCheck2,
  Layers,
  ArrowRight,
} from 'lucide-react'
import { toast } from 'react-toastify'
import { Modal } from '../../components/ui/Modal'
import { getBearerToken } from '../../services/auth'
import { API_BASE_URL } from '../../services/api'

export function ImportSurveyModal({ isOpen, onClose, onSuccess, villageOptions = [] }) {
  const [selectedFile, setSelectedFile] = useState(null)
  const [selectedVillageId, setSelectedVillageId] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [result, setResult] = useState(null)
  const fileInputRef = useRef(null)

  const handleDownloadTemplate = () => {
    const token = getBearerToken()

    fetch(`${API_BASE_URL}/surveys/import/template`, {
      headers: {
        Authorization: token ? (token.startsWith('Bearer ') ? token : `Bearer ${token}`) : '',
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Gagal mengunduh template')
        return res.blob()
      })
      .then((blob) => {
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `Template_Import_Survei_PHS_${new Date().getFullYear()}.csv`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(url)
        toast.success('Template impor berhasil diunduh.')
      })
      .catch((err) => {
        toast.error('Gagal mengunduh template: ' + err.message)
      })
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      const ext = file.name.split('.').pop().toLowerCase()
      if (!['csv', 'txt', 'xls', 'json'].includes(ext)) {
        toast.warning('Format berkas harus .csv, .xls, atau .json.')
        return
      }
      setSelectedFile(file)
      setResult(null)
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) {
      toast.warning('Silakan pilih berkas CSV atau Excel terlebih dahulu.')
      return
    }

    try {
      setIsUploading(true)
      const token = getBearerToken()

      const formData = new FormData()
      formData.append('file', selectedFile)
      if (selectedVillageId) {
        formData.append('village_id', selectedVillageId)
      }

      const response = await fetch(`${API_BASE_URL}/surveys/import`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: token ? (token.startsWith('Bearer ') ? token : `Bearer ${token}`) : '',
        },
        body: formData,
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Gagal memproses data impor.')
      }

      setResult(data)
      if (data.success_count > 0) {
        toast.success(`Berhasil mengimpor ${data.success_count} data survei!`)
        if (onSuccess) onSuccess()
      } else {
        toast.error('Tidak ada data yang berhasil diimpor. Periksa daftar kesalahan.')
      }
    } catch (err) {
      toast.error('Kesalahan impor: ' + err.message)
    } finally {
      setIsUploading(false)
    }
  }

  const handleResetModal = () => {
    setSelectedFile(null)
    setResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleResetModal}
      title="Impor Data Survei Lapangan"
      size="lg"
    >
      <div className="space-y-6">
        {/* Step 1: Download Template */}
        <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-500/10 border border-teal-200/60 dark:border-teal-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-teal-600 text-white shrink-0 mt-0.5">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-teal-950 dark:text-teal-200">Unduh Format Template Standar</h4>
              <p className="text-xs text-teal-800 dark:text-teal-300 mt-0.5">
                Gunakan template CSV dengan susunan kolom dan kode pertanyaan instrumen aktif PHS.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200 hover:bg-teal-100/50 rounded-xl text-xs font-bold transition-all shadow-xs shrink-0 cursor-pointer"
          >
            <Download size={15} />
            <span>Unduh Template .CSV</span>
          </button>
        </div>

        {/* Step 2: Form Upload */}
        <div className="space-y-4">
          {villageOptions.length > 0 && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Desa / Kelurahan Sasaran (Opsional / Default)
              </label>
              <select
                value={selectedVillageId}
                onChange={(e) => setSelectedVillageId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#115e59]"
              >
                <option value="">Gunakan Desa dari Baris Berkas (Otomatis)</option>
                {villageOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Jika kolom <code>desa_id</code> pada berkas kosong, sistem akan mengaitkannya ke desa yang dipilih di atas.
              </p>
            </div>
          )}

          {/* File Picker */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Pilih Berkas (.csv / .xls)
            </label>
            <input
              type="file"
              ref={fileInputRef}
              accept=".csv,.txt,.xls,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`p-6 border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all ${
                selectedFile
                  ? 'border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20'
                  : 'border-slate-300 dark:border-slate-700 hover:border-[#115e59] bg-slate-50/50 dark:bg-slate-800/40'
              }`}
            >
              <UploadCloud
                size={36}
                className={`mx-auto mb-2 ${selectedFile ? 'text-emerald-600' : 'text-slate-400'}`}
              />
              {selectedFile ? (
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                  <span className="inline-block mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    Klik untuk mengganti berkas
                  </span>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Klik atau Seret Berkas ke Area Ini
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Mendukung berkas CSV atau spreadsheet Excel (.csv, .xls)</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Step 3: Result Feedback */}
        {result && (
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Ringkasan Pemrosesan
              </h5>
              <div className="flex gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                  {result.success_count} Berhasil
                </span>
                {result.failed_count > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                    {result.failed_count} Gagal
                  </span>
                )}
              </div>
            </div>

            {Array.isArray(result.errors) && result.errors.length > 0 && (
              <div className="mt-2 max-h-40 overflow-y-auto space-y-1.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/50">
                <p className="text-[11px] font-bold text-rose-600 mb-1">Daftar Baris Tidak Lolos Validasi:</p>
                {result.errors.map((err, idx) => (
                  <div key={idx} className="text-xs text-rose-700 dark:text-rose-400 flex items-start gap-1.5">
                    <span className="font-mono font-bold bg-rose-100 dark:bg-rose-950/60 px-1 rounded shrink-0">
                      Baris {err.baris}:
                    </span>
                    <span>{err.pesan}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleResetModal}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {result ? 'Tutup' : 'Batal'}
          </button>
          <button
            type="button"
            disabled={!selectedFile || isUploading}
            onClick={handleUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#115e59] hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            {isUploading ? (
              <>
                <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <span>Memproses Impor...</span>
              </>
            ) : (
              <>
                <UploadCloud size={16} />
                <span>Mulai Impor Data</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  )
}
