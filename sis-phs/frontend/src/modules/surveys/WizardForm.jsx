import { useMemo, useState, useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useForm, Controller } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Save,
  User,
  MapPin,
  Hash,
  Activity,
  Info,
  History,
  ShieldCheck,
  UserCheck,
  ArrowRight,
  Check,
  Layers,
  FileCheck2,
  Calendar
} from 'lucide-react'
import { toast } from 'react-toastify'
import Select from 'react-select'
import { apiRequest } from '../../services/api'
import { getCurrentRole, getAuthSession, normalizeRole } from '../../services/auth'
import { evaluateBranchingCondition } from './branchingHelper'

export const calculateAgeFromBirthDate = (birthDateString) => {
  if (!birthDateString) return ''
  const birth = new Date(birthDateString)
  if (isNaN(birth.getTime())) return ''
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const monthDiff = today.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--
  }
  return age >= 0 ? age : 0
}

export default function WizardForm() {
  const [step, setStep] = useState(1)
  const [questionsData, setQuestionsData] = useState({ questionnaire_id: null, title: '', sections: [], questions: [] })
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [fetchError, setFetchError] = useState(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [questionDirection, setQuestionDirection] = useState(1)
  const autoAdvanceTimerRef = useRef(null)
  const visibleQuestionsLengthRef = useRef(0)
  const [consentModal, setConsentModal] = useState({
    isOpen: false,
    isAgreed: false,
    formData: null,
  })

  const rawRole = getCurrentRole()
  const authSession = getAuthSession()
  const userRole = normalizeRole(rawRole || authSession?.user?.roles?.[0] || '')
  const surveyorDisplayName = authSession?.user?.full_name || authSession?.user?.name || 'Petugas Surveyor'
  const isPuskesmasOrAdmin = userRole === 'puskesmas' || userRole === 'admin' || userRole === 'dinkes'
  const [villageOptions, setVillageOptions] = useState([])
  const [loadingVillages, setLoadingVillages] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    trigger,
    setError,
    clearErrors,
    setValue,
    control,
    formState: { errors },
  } = useForm({
    defaultValues: {
      gender: 'L',
      birth_date: '',
      umur: '',
      surveyor_role: userRole === 'puskesmas' ? 'NAKES' : 'KADER',
      village_id: '',
    },
  })

  const handleBirthDateChange = (e) => {
    const val = e.target.value
    setValue('birth_date', val, { shouldValidate: true })
    if (val) {
      const calculatedAge = calculateAgeFromBirthDate(val)
      if (calculatedAge !== '') {
        setValue('umur', calculatedAge, { shouldValidate: true })
        clearErrors('umur')
      }
    }
  }

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit_id')

  const allFormValues = watch()
  const ageValue = Number(allFormValues.umur || 0)
  const currentGender = allFormValues.gender || 'L'

  // Fetch villages for Puskesmas or Admin roles
  useEffect(() => {
    if (isPuskesmasOrAdmin) {
      let alive = true
      const fetchVillages = async () => {
        try {
          setLoadingVillages(true)
          const session = getAuthSession()
          const pkmId = session?.user?.puskesmas_id || session?.user?.scope?.puskesmas_id
          const url = pkmId ? `/lookups/villages?puskesmas_id=${pkmId}` : '/lookups/villages?all=1'
          const res = await apiRequest(url)
          if (!alive) return
          const list = (res?.data || []).map((v) => ({
            value: String(v.id),
            label: v.district?.name ? `${v.name} (Kec. ${v.district.name})` : v.name,
          }))
          setVillageOptions(list)
        } catch (err) {
          console.error('Failed to load villages', err)
        } finally {
          if (alive) setLoadingVillages(false)
        }
      }
      fetchVillages()
      return () => {
        alive = false
      }
    }
  }, [isPuskesmasOrAdmin])

  // Fetch Questionnaire and Existing Data (if edit mode)
  useEffect(() => {
    const fetchQuestionsAndExisting = async () => {
      try {
        setIsLoading(true)
        const response = await apiRequest('/kader/surveys/questions')
        setQuestionsData(response)
        setFetchError(null)

        if (editId) {
          try {
            const existingRes = await apiRequest(`/kader/surveys/history/${editId}`)
            const item = existingRes?.data
            if (item) {
              setValue('nik', item.respondentNik || item.respondent?.nik || '')
              setValue('no_kk', item.householdNo || item.household?.no_kk || '')
              setValue('nama', item.respondentName || item.respondent?.name || '')
              const bDate = item.birthDate || item.birth_date || item.respondent?.birth_date || ''
              setValue('birth_date', bDate ? bDate.split('T')[0] : '')
              setValue('umur', item.age || item.respondent?.age || 0)
              setValue('gender', item.gender || item.respondent?.gender || 'L')
              setValue('rt', item.rt || item.household?.rt || '')
              setValue('rw', item.rw || item.household?.rw || '')
              setValue('alamat', item.address || item.household?.address || '')
              if (item.village_id || item.household?.village_id) {
                setValue('village_id', String(item.village_id || item.household?.village_id))
              }

              if (Array.isArray(item.answers)) {
                item.answers.forEach((ans) => {
                  if (ans.question_item_id) {
                    setValue(
                      `q_${ans.question_item_id}`,
                      ans.answer_option_id ? String(ans.answer_option_id) : (ans.raw_value || ans.answer_text)
                    )
                  }
                })
              }
            }
          } catch (err) {
            toast.error('Gagal memuat data survei lama: ' + err.message)
          }
        }
      } catch (error) {
        setFetchError(error.message || 'Gagal memuat kuesioner')
      } finally {
        setIsLoading(false)
      }
    }
    fetchQuestionsAndExisting()
  }, [editId, setValue])

  // 1. Reactive visible questions computation based on age AND branching dependencies
  const visibleQuestions = useMemo(() => {
    if (!questionsData.questions || questionsData.questions.length === 0) {
      return []
    }

    return questionsData.questions.filter((question) => {
      // Demographic age filter
      if (question.condition?.min_age > 0 && ageValue < Number(question.condition.min_age)) return false
      if (question.condition?.max_age > 0 && ageValue > Number(question.condition.max_age)) return false
      if (question.condition?.type === 'age_max' && ageValue > Number(question.condition.value || 0)) return false
      if (question.condition?.type === 'age_min' && ageValue < Number(question.condition.value || 0)) return false

      // Branching rule evaluation
      return evaluateBranchingCondition(question, allFormValues, questionsData.questions)
    })
  }, [ageValue, allFormValues, questionsData.questions])

  // 2. Auto-Reset on Hide: Clear form values and validation errors for hidden conditional questions
  const visibleQuestionIds = useMemo(
    () => new Set(visibleQuestions.map((q) => q.id)),
    [visibleQuestions]
  )

  useEffect(() => {
    if (!questionsData.questions || questionsData.questions.length === 0) return

    questionsData.questions.forEach((q) => {
      if (!visibleQuestionIds.has(q.id)) {
        const currentVal = allFormValues[`q_${q.id}`]
        if (currentVal !== undefined && currentVal !== null && currentVal !== '') {
          setValue(`q_${q.id}`, null)
          clearErrors(`q_${q.id}`)
        }
      }
    })
  }, [visibleQuestionIds, questionsData.questions, setValue, clearErrors, allFormValues])

  // 3. Progress tracking
  const answeredCount = visibleQuestions.filter((question) => {
    const answer = allFormValues[`q_${question.id}`]
    return Boolean(answer)
  }).length

  const progressPercent = visibleQuestions.length > 0
    ? Math.round((answeredCount / visibleQuestions.length) * 100)
    : 0

  const canSubmit = visibleQuestions.length > 0 && answeredCount === visibleQuestions.length

  visibleQuestionsLengthRef.current = visibleQuestions.length

  const safeQuestionIndex = visibleQuestions.length > 0
    ? Math.min(currentQuestionIndex, visibleQuestions.length - 1)
    : 0
  const activeQuestion = visibleQuestions[safeQuestionIndex] || null
  const isLastQuestion = visibleQuestions.length > 0 && safeQuestionIndex === visibleQuestions.length - 1

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current)
      }
    }
  }, [])

  // Demographic age group preview
  const ageCategory = useMemo(() => {
    if (!allFormValues.umur && allFormValues.umur !== 0) return null
    const num = Number(allFormValues.umur)
    if (isNaN(num) || num < 0) return null
    if (num < 1) return { label: 'Bayi', desc: '< 1 Tahun', color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' }
    if (num <= 5) return { label: 'Balita', desc: '1 - 5 Tahun', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' }
    if (num <= 17) return { label: 'Anak / Remaja', desc: '6 - 17 Tahun', color: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20' }
    if (num <= 59) return { label: 'Usia Produktif', desc: '18 - 59 Tahun', color: 'bg-teal-500/10 text-[#115e59] dark:text-teal-300 border-teal-500/20' }
    return { label: 'Lansia', desc: 'â‰¥ 60 Tahun', color: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20' }
  }, [allFormValues.umur])

  // Modules preview for Step 1 radar
  const activeModulesPreview = useMemo(() => {
    const set = new Set()
    const pool = ageValue > 0 ? visibleQuestions : (questionsData.questions || [])
    pool.forEach((q) => {
      if (q.section_title) set.add(q.section_title)
      else if (q.indicator?.short_name) set.add(q.indicator.short_name)
      else if (q.indicator?.name) set.add(q.indicator.name)
    })
    return Array.from(set)
  }, [visibleQuestions, ageValue, questionsData.questions])

  const onSubmit = async (data) => {
    let hasMissingAnswers = false

    visibleQuestions.forEach((question) => {
      const answer = data[`q_${question.id}`]
      if (question.is_mandatory && !answer) {
        hasMissingAnswers = true
        setError(`q_${question.id}`, {
          type: 'required',
          message: 'Jawaban wajib dipilih.',
        })
      }
    })

    if (hasMissingAnswers) {
      toast.error('Masih ada pertanyaan wajib yang belum dijawab.')
      return
    }

    // Trigger popup konfirmasi & pertanggungjawaban kader
    setConsentModal({
      isOpen: true,
      isAgreed: false,
      formData: data,
    })
  }

  const handleConfirmedSubmit = async () => {
    if (!consentModal.formData || !consentModal.isAgreed || isSubmitting) return

    const data = consentModal.formData
    const responses = visibleQuestions.map((question) => ({
      question_item_id: question.id,
      answer: data[`q_${question.id}`] || null,
    }))

    const finalPayload = {
      questionnaire_id: questionsData.questionnaire_id,
      surveyor_role: data.surveyor_role || (userRole === 'puskesmas' ? 'NAKES' : 'KADER'),
      respondent: {
        no_kk: data.no_kk,
        nik: data.nik,
        nama: data.nama,
        birth_date: data.birth_date || null,
        umur: Number(data.umur || 0),
        gender: data.gender,
        education: data.education || '',
        occupation: data.occupation || '',
        village_id: data.village_id || undefined,
        rt: data.rt,
        rw: data.rw,
        alamat: data.alamat,
      },
      responses,
    }

    try {
      setIsSubmitting(true)
      let response
      if (editId) {
        const reason = window.prompt('Masukkan alasan revisi data survei ini (wajib, min 5 karakter):')
        if (!reason || reason.trim().length < 5) {
          toast.error('Alasan revisi wajib diisi minimal 5 karakter.')
          setIsSubmitting(false)
          return
        }
        response = await apiRequest(`/kader/surveys/${editId}`, {
          method: 'PUT',
          body: {
            ...finalPayload,
            revision_reason: reason.trim(),
          },
        })
        toast.success('Revisi survei berhasil disimpan!')
      } else {
        response = await apiRequest('/kader/surveys', {
          method: 'POST',
          body: finalPayload,
        })
        toast.success('Survei berhasil disimpan!')
      }
      setConsentModal({ isOpen: false, isAgreed: false, formData: null })
      navigate(`/kader/surveys/summary/${response.survey_id}`)
    } catch (error) {
      toast.error('Terjadi kesalahan: ' + (error.message || 'Gagal menyimpan survei'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openQuestionnaireStep = async () => {
    const fieldsToTrigger = ['no_kk', 'nik', 'nama', 'umur', 'gender', 'rt', 'rw', 'alamat']
    if (isPuskesmasOrAdmin && villageOptions.length > 0) {
      fieldsToTrigger.push('village_id')
    }
    const isValid = await trigger(fieldsToTrigger)
    if (!isValid) {
      toast.warning('Silakan lengkapi semua kolom identitas responden terlebih dahulu.')
      return
    }

    if (!editId) {
      try {
        const nik = watch('nik')
        const response = await apiRequest('/kader/surveys/check-nik', {
          method: 'POST',
          body: { nik },
        })
        if (response.exists) {
          toast.warning(response.message || 'NIK ini sudah mengisi survei bulan ini.')
          return
        }
      } catch (error) {
        toast.error('Gagal mengecek validasi NIK. Silakan coba lagi.')
        return
      }
    }

    setQuestionDirection(1)
    setCurrentQuestionIndex(0)
    setStep(2)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleFormSubmit = async (event) => {
    if (step === 1) {
      event.preventDefault()
      await openQuestionnaireStep()
      return
    }

    await handleSubmit(onSubmit)(event)
  }

  const clearAutoAdvance = () => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current)
      autoAdvanceTimerRef.current = null
    }
  }

  const prevStep = () => {
    clearAutoAdvance()
    setStep(1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handlePrevQuestion = () => {
    clearAutoAdvance()
    setQuestionDirection(-1)
    setCurrentQuestionIndex((prev) => Math.max(0, Math.min(prev, visibleQuestions.length - 1) - 1))
  }

  const handleNextQuestion = () => {
    clearAutoAdvance()
    if (!activeQuestion) return
    const currentAnswer = allFormValues[`q_${activeQuestion.id}`]
    if (!currentAnswer) {
      setError(`q_${activeQuestion.id}`, { type: 'manual', message: 'Pilih atau isi jawaban terlebih dahulu' })
      return
    }
    if (safeQuestionIndex < visibleQuestions.length - 1) {
      setQuestionDirection(1)
      setCurrentQuestionIndex(safeQuestionIndex + 1)
    }
  }

  const handleOptionAutoAdvance = (questionId) => {
    clearErrors(`q_${questionId}`)
    clearAutoAdvance()
    autoAdvanceTimerRef.current = setTimeout(() => {
      setQuestionDirection(1)
      setCurrentQuestionIndex((prev) => {
        const maxIdx = Math.max(0, visibleQuestionsLengthRef.current - 1)
        const clamped = Math.min(prev, maxIdx)
        return clamped < maxIdx ? clamped + 1 : clamped
      })
    }, 180)
  }

  // React-Select custom theme styling
  const customSelectStyles = {
    control: (base, state) => ({
      ...base,
      backgroundColor: 'transparent',
      borderColor: state.isFocused ? '#115e59' : 'rgba(226, 232, 240, 0.8)',
      borderRadius: '1rem',
      padding: '4px 6px',
      fontSize: '0.875rem',
      fontWeight: 600,
      boxShadow: state.isFocused ? '0 0 0 2px rgba(17, 94, 89, 0.15)' : 'none',
      '&:hover': {
        borderColor: '#115e59',
      },
    }),
    singleValue: (base) => ({
      ...base,
      fontSize: '0.875rem',
      fontWeight: 600,
      color: 'inherit',
    }),
    input: (base) => ({
      ...base,
      fontSize: '0.875rem',
      fontWeight: 600,
      color: 'inherit',
    }),
    placeholder: (base) => ({
      ...base,
      fontSize: '0.875rem',
      fontWeight: 600,
      color: '#94a3b8',
    }),
    menu: (base) => ({
      ...base,
      borderRadius: '1rem',
      overflow: 'hidden',
      zIndex: 50,
      backgroundColor: '#ffffff',
      border: '1px solid rgba(226, 232, 240, 0.9)',
      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
    }),
    option: (base, state) => ({
      ...base,
      fontSize: '0.875rem',
      backgroundColor: state.isSelected
        ? '#115e59'
        : state.isFocused
        ? 'rgba(17, 94, 89, 0.08)'
        : 'transparent',
      color: state.isSelected ? '#ffffff' : '#1e293b',
      cursor: 'pointer',
      fontWeight: state.isSelected ? '700' : '600',
    }),
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[460px] items-center justify-center p-6">
        <div className="flex flex-col items-center space-y-4 text-center">
          <div className="relative flex items-center justify-center">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#115e59]/20 border-t-[#115e59]" />
            <Activity size={20} className="absolute text-[#115e59] animate-pulse" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-white">Menyiapkan Kuesioner PHS</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Mengambil konfigurasi instrumen & aturan adaptif...</p>
          </div>
        </div>
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="max-w-md w-full p-6 text-center rounded-3xl border border-rose-200/80 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20">
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 flex items-center justify-center">
            <Activity size={24} />
          </div>
          <h3 className="text-base font-bold text-rose-700 dark:text-rose-300">Gagal Memuat Kuesioner</h3>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fetchError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-28 sm:pb-12 pt-2 sm:pt-4">
      {/* 1. HEADER */}
      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          {editId ? 'Revisi Data Survei PHS' : 'Pendataan Survei Baru'}
        </h1>
        <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-1">
          {editId
            ? 'Perbarui jawaban atau identitas responden dengan jejak audit revisi.'
            : questionsData.title || 'Formulir Wawancara Indikator Keluarga Sehat'}
        </p>

        {/* Audit mode notice */}
        {editId && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-3">
            <History size={18} className="shrink-0 text-amber-600" />
            <span>
              <strong>Mode Revisi Terproteksi:</strong> NIK dan Nomor KK dikunci untuk menjaga integritas data riwayat keluarga.
            </span>
          </div>
        )}
      </div>

      {/* FORM CORE */}
      <form
        autoComplete="off"
        onSubmit={handleFormSubmit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && step === 1 && event.target.tagName !== 'TEXTAREA') {
            event.preventDefault()
            openQuestionnaireStep()
          }
        }}
        className="space-y-6"
      >
        {/* =========================================================================
            STEP 1: BENTO GRID IDENTITAS RESPONDEN
            ========================================================================= */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 animate-in fade-in duration-300">
            
            {/* BENTO TILE A: IDENTITAS KEPENDUDUKAN (Col 12 / lg: 7) */}
            <div className="lg:col-span-7 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center shrink-0">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800 dark:text-white">Dokumen Kependudukan</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Pastikan 16 digit angka sesuai KTP & Kartu Keluarga</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* No KK */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      No. Kartu Keluarga (KK) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Hash size={16} />
                      </div>
                      <input
                        autoComplete="off"
                        inputMode="numeric"
                        disabled={Boolean(editId)}
                        {...register('no_kk', {
                          required: 'Nomor KK wajib diisi',
                          pattern: { value: /^[0-9]{16}$/, message: 'Nomor KK harus tepat 16 digit angka' },
                        })}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold tracking-wide text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                        placeholder="Contoh: 3172012301000001"
                      />
                    </div>
                    {errors.no_kk && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.no_kk.message}</p>
                    )}
                  </div>

                  {/* NIK Responden */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      NIK Responden <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Hash size={16} />
                      </div>
                      <input
                        autoComplete="off"
                        inputMode="numeric"
                        disabled={Boolean(editId)}
                        {...register('nik', {
                          required: 'NIK wajib diisi',
                          pattern: { value: /^[0-9]{16}$/, message: 'NIK harus tepat 16 digit angka' },
                        })}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold tracking-wide text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                        placeholder="Contoh: 3172010101900002"
                      />
                    </div>
                    {errors.nik && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.nik.message}</p>
                    )}
                  </div>

                  {/* Nama Lengkap */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Nama Lengkap Responden <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <User size={16} />
                      </div>
                      <input
                        autoComplete="off"
                        {...register('nama', { required: 'Nama lengkap wajib diisi' })}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] transition-all"
                        placeholder="Contoh: Budi Santoso"
                      />
                    </div>
                    {errors.nama && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.nama.message}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* BENTO TILE B: PROFIL DEMOGRAFI & GENDER (Col 12 / lg: 5) */}
            <div className="lg:col-span-5 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center shrink-0">
                    <UserCheck size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800 dark:text-white">Demografi Responden</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Kategori usia mengaktifkan modul adaptif</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Tanggal Lahir (dengan Auto-Counting Umur) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Tanggal Lahir
                      </label>
                      <span className="inline-flex items-center text-[11px] font-bold text-[#115e59] dark:text-teal-400">
                        Auto-Hitung Umur
                      </span>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Calendar size={16} />
                      </div>
                      <input
                        type="date"
                        max={new Date().toISOString().split('T')[0]}
                        {...register('birth_date', {
                          onChange: handleBirthDateChange,
                        })}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] transition-all cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Umur Input with Dynamic Category Badge */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Umur (Tahun) <span className="text-rose-500">*</span>
                      </label>
                      {ageCategory && (
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${ageCategory.color}`}>
                          <span>{ageCategory.label}</span>
                          <span className="opacity-75">({ageCategory.desc})</span>
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        autoComplete="off"
                        type="number"
                        inputMode="numeric"
                        {...register('umur', {
                          required: 'Umur wajib diisi',
                          min: { value: 0, message: 'Umur tidak valid' },
                        })}
                        className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] transition-all"
                        placeholder="Masukkan angka tahun (misal: 35)"
                      />
                    </div>
                    {errors.umur && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.umur.message}</p>
                    )}
                    {watch('birth_date') && (
                      <p className="mt-1 text-[11px] text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1">
                        <Check size={12} className="stroke-[3]" /> Otomatis dihitung berdasarkan tanggal lahir ({watch('umur') || 0} tahun)
                      </p>
                    )}
                  </div>

                  {/* Jenis Kelamin: Modern Segmented Bento Buttons */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Jenis Kelamin <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setValue('gender', 'L')}
                        className={`py-3 px-3 rounded-2xl border text-center font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          currentGender === 'L'
                            ? 'bg-[#115e59] text-white border-[#115e59] shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <User size={16} />
                        <span>Laki-laki</span>
                        {currentGender === 'L' && <Check size={14} className="stroke-[3]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setValue('gender', 'P')}
                        className={`py-3 px-3 rounded-2xl border text-center font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          currentGender === 'P'
                            ? 'bg-[#115e59] text-white border-[#115e59] shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <User size={16} />
                        <span>Perempuan</span>
                        {currentGender === 'P' && <Check size={14} className="stroke-[3]" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BENTO TILE C: WILAYAH ADMINISTRATIF & DOMISILI (Col 12 / lg: 8) */}
            <div className="lg:col-span-8 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center shrink-0">
                  <MapPin size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800 dark:text-white">Wilayah & Domisili</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tentukan RT/RW dan titik alamat tempat tinggal</p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Desa / Kelurahan Binaan (Khusus Puskesmas & Admin) */}
                {isPuskesmasOrAdmin && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Desa / Kelurahan Binaan <span className="text-rose-500">*</span>
                    </label>
                    <Controller
                      name="village_id"
                      control={control}
                      rules={{ required: isPuskesmasOrAdmin && villageOptions.length > 0 ? 'Desa/Kelurahan binaan wajib dipilih' : false }}
                      render={({ field }) => (
                        <Select
                          {...field}
                          styles={customSelectStyles}
                          options={villageOptions}
                          isLoading={loadingVillages}
                          placeholder={loadingVillages ? 'Memuat daftar desa binaan...' : 'Pilih Desa / Kelurahan Binaan...'}
                          className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-white text-sm font-semibold"
                          value={villageOptions.find((opt) => opt.value === String(field.value)) || null}
                          onChange={(selected) => field.onChange(selected ? selected.value : '')}
                          isClearable
                        />
                      )}
                    />
                    {errors.village_id && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.village_id.message}</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  {/* RT */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      RT <span className="text-rose-500">*</span>
                    </label>
                    <Controller
                      name="rt"
                      control={control}
                      rules={{ required: 'RT wajib dipilih' }}
                      render={({ field }) => (
                        <Select
                          {...field}
                          styles={customSelectStyles}
                          options={Array.from({ length: 99 }, (_, i) => {
                            const val = String(i + 1).padStart(3, '0')
                            return { value: val, label: `RT ${val}` }
                          })}
                          placeholder="Pilih RT..."
                          className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-white text-sm font-semibold"
                          value={field.value ? { value: field.value, label: `RT ${field.value}` } : null}
                          onChange={(selected) => field.onChange(selected ? selected.value : '')}
                          isClearable
                        />
                      )}
                    />
                    {errors.rt && <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.rt.message}</p>}
                  </div>

                  {/* RW */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      RW <span className="text-rose-500">*</span>
                    </label>
                    <Controller
                      name="rw"
                      control={control}
                      rules={{ required: 'RW wajib dipilih' }}
                      render={({ field }) => (
                        <Select
                          {...field}
                          styles={customSelectStyles}
                          options={Array.from({ length: 99 }, (_, i) => {
                            const val = String(i + 1).padStart(3, '0')
                            return { value: val, label: `RW ${val}` }
                          })}
                          placeholder="Pilih RW..."
                          className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-white text-sm font-semibold"
                          value={field.value ? { value: field.value, label: `RW ${field.value}` } : null}
                          onChange={(selected) => field.onChange(selected ? selected.value : '')}
                          isClearable
                        />
                      )}
                    />
                    {errors.rw && <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.rw.message}</p>}
                  </div>
                </div>

                {/* Alamat Lengkap */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Alamat Lengkap Responden <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute top-3.5 left-0 pl-3.5 flex items-start pointer-events-none text-slate-400">
                      <MapPin size={16} />
                    </div>
                    <textarea
                      {...register('alamat', { required: 'Alamat lengkap wajib diisi' })}
                      rows="2"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59] transition-all"
                      placeholder="Contoh: Jl. Melati No. 14, Dusun Mawar"
                    />
                  </div>
                  {errors.alamat && <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.alamat.message}</p>}
                </div>
              </div>
            </div>

            {/* BENTO TILE D: RADAR KESIAPAN MODUL KUESIONER (Col 12 / lg: 4) */}
            <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl border border-teal-200/60 dark:border-teal-500/20 bg-teal-50/40 dark:bg-teal-950/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="w-8 h-8 rounded-xl bg-[#115e59] text-white flex items-center justify-center shadow-xs">
                    <Layers size={16} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white">Radar Modul Aktif</h3>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                  Sistem secara pintar menyaring modul kuesioner yang sesuai dengan profil umur responden.
                </p>

                <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-teal-200/40 dark:border-teal-800/40 mb-3">
                  <div className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">Estimasi Pertanyaan</div>
                  <div className="text-xl font-black text-[#115e59] dark:text-teal-300 mt-0.5">
                    {ageValue > 0 ? visibleQuestions.length : (questionsData.questions?.length || 0)} Pertanyaan Siap
                  </div>
                  {ageValue <= 0 && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 italic">
                      *Tentukan tanggal lahir / umur responden untuk melihat modul adaptif.
                    </p>
                  )}
                </div>

                {activeModulesPreview.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">Topik Terbuka:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeModulesPreview.slice(0, 5).map((mod, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-teal-100/80 dark:bg-teal-900/50 text-[#115e59] dark:text-teal-200 text-[10px] font-bold"
                        >
                          {mod}
                        </span>
                      ))}
                      {activeModulesPreview.length > 5 && (
                        <span className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                          +{activeModulesPreview.length - 5} lainnya
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* =========================================================================
            STEP 2: BENTO GRID KUESIONER INDIKATOR SEHAT
            ========================================================================= */}
        {step === 2 && (
          <div className="space-y-5 animate-in fade-in duration-300">
            {/* BENTO HUD / PROGRESS CARD (non-sticky so it never blocks survey entry on scroll) */}
            <div className="p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 flex items-center justify-center shrink-0 font-bold text-xs">
                    {watch('gender') === 'L' ? 'PA' : 'PI'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {watch('nama') || 'Responden'}
                    </div>
                    <div className="mt-0.5 flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{ageValue} Tahun &bull; {currentGender === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                      <span className="hidden sm:inline">&bull;</span>
                      <span>RT {watch('rt') || '-'} / RW {watch('rw') || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 sm:pt-0 sm:border-t-0 flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      Pertanyaan {visibleQuestions.length > 0 ? safeQuestionIndex + 1 : 0} dari {visibleQuestions.length}
                    </div>
                    <div className="text-xs font-extrabold text-[#115e59] dark:text-teal-300">
                      {answeredCount} dari {visibleQuestions.length} Terjawab
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-full bg-teal-50 dark:bg-teal-500/10 text-[#115e59] dark:text-teal-300 font-black text-sm border border-teal-200/50 dark:border-teal-500/20">
                    {progressPercent}%
                  </div>
                </div>
              </div>

              {/* Progress Bar Line */}
              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#115e59] transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* SINGLE QUESTION CARD (1 BY 1 WITH SLIDE ANIMATION) */}
            <div className="overflow-hidden">
              <AnimatePresence mode="wait" custom={questionDirection}>
                {activeQuestion ? (() => {
                  const q = activeQuestion
                  const idx = safeQuestionIndex
                  const isSubQuestion = Boolean(q.parent_question_id || (q.dependencies && q.dependencies.length > 0))
                  const currentAnswer = allFormValues[`q_${q.id}`]
                  const isAnswered = Boolean(currentAnswer)

                  return (
                    <motion.div
                      key={q.id}
                      custom={questionDirection}
                      initial={{ opacity: 0, x: questionDirection >= 0 ? 40 : -40 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: questionDirection >= 0 ? -40 : 40 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className={`p-5 sm:p-6 rounded-3xl border transition-colors duration-200 ${
                        isAnswered
                          ? 'border-teal-200/70 dark:border-teal-800/40 bg-white dark:bg-slate-900 shadow-2xs'
                          : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {/* Conditional Header Label */}
                      {isSubQuestion && (
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                          Pertanyaan Lanjutan
                        </div>
                      )}

                      {/* Question Header & Chips */}
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#115e59] dark:text-teal-300 text-xs font-black">
                            {idx + 1}
                          </span>
                          {q.section_title && (
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {q.section_title}
                            </span>
                          )}
                          {q.indicator?.short_name && (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/40 text-[#115e59] dark:text-teal-300 border border-teal-200/40 dark:border-teal-700/40">
                              {q.indicator.short_name}
                            </span>
                          )}
                        </div>

                        {/* Status indicator */}
                        <div>
                          {isAnswered ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200/60 dark:border-emerald-800/60">
                              <CheckCircle2 size={12} />
                              <span>Terjawab</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 text-[10px] font-bold">
                              Belum
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Question Text */}
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
                        {q.text}
                      </h3>

                      {/* Help text */}
                      {q.help_text && (
                        <div className="mt-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                          <Info size={14} className="text-[#115e59] dark:text-teal-400 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{q.help_text}</span>
                        </div>
                      )}

                      {/* Option Bento Tiles */}
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {q.options && q.options.length > 0 ? (
                          q.options.map((opt) => {
                            const optionValue = opt.id != null ? String(opt.id) : String(opt.value)
                            const isSelected = String(currentAnswer) === optionValue
                            return (
                              <label key={opt.id ?? opt.value} className="relative block cursor-pointer">
                                <input
                                  type="radio"
                                  value={optionValue}
                                  {...register(`q_${q.id}`, {
                                    onChange: () => handleOptionAutoAdvance(q.id),
                                  })}
                                  className="peer sr-only"
                                />
                                <div
                                  className={`flex min-h-[58px] items-center justify-between p-3.5 rounded-2xl border-2 transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                                    isSelected
                                      ? 'border-[#115e59] bg-teal-50/70 dark:bg-[#115e59]/20 text-[#115e59] dark:text-teal-200 font-bold'
                                      : 'border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 font-semibold'
                                  }`}
                                >
                                  <span className="text-xs sm:text-sm">{opt.label}</span>
                                  <div
                                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2 transition-colors ${
                                      isSelected
                                        ? 'border-[#115e59] bg-[#115e59] text-white'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {isSelected && <Check size={12} strokeWidth={3} />}
                                  </div>
                                </div>
                              </label>
                            )
                          })
                        ) : (
                          <div className="col-span-full">
                            <input
                              autoComplete="off"
                              type="text"
                              {...register(`q_${q.id}`, {
                                onChange: () => clearErrors(`q_${q.id}`),
                              })}
                              className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#115e59]"
                              placeholder="Ketikkan jawaban di sini..."
                            />
                          </div>
                        )}
                      </div>

                      {errors[`q_${q.id}`] && (
                        <p className="mt-2 text-xs font-semibold text-rose-500">{errors[`q_${q.id}`].message}</p>
                      )}
                    </motion.div>
                  )
                })() : null}
              </AnimatePresence>

              {visibleQuestions.length === 0 && (
                <div className="p-8 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Belum ada pertanyaan yang cocok dengan profil usia responden saat ini.
                  </p>
                  <button
                    type="button"
                    onClick={prevStep}
                    className="mt-3 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold hover:bg-slate-300"
                  >
                    Kembali dan Sesuaikan Data Usia
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            MOBILE-FIRST FLOATING ACTION DOCK / BOTTOM BAR
            ========================================================================= */}
        <div className="fixed bottom-0 left-0 right-0 sm:static bg-white/95 dark:bg-slate-900/95 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none border-t border-slate-200/80 dark:border-slate-800 sm:border-none p-3.5 sm:p-0 z-40">
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            {step === 2 && (
              <button
                type="button"
                onClick={safeQuestionIndex === 0 ? prevStep : handlePrevQuestion}
                disabled={isSubmitting}
                className="flex-1 sm:flex-none sm:w-48 py-3.5 px-4 rounded-2xl font-bold text-xs sm:text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <ChevronLeft size={18} />
                <span>{safeQuestionIndex === 0 ? 'Identitas' : 'Sebelumnya'}</span>
              </button>
            )}

            {step === 1 ? (
              <button
                type="button"
                onClick={openQuestionnaireStep}
                className="w-full py-4 px-6 rounded-2xl font-bold text-sm bg-[#115e59] hover:bg-[#134e4a] active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <span>Lanjut ke Kuesioner</span>
                <ArrowRight size={18} />
              </button>
            ) : !isLastQuestion ? (
              <button
                type="button"
                onClick={handleNextQuestion}
                disabled={visibleQuestions.length === 0}
                className="flex-2 sm:flex-1 py-3.5 sm:py-4 px-6 rounded-2xl font-bold text-xs sm:text-sm bg-[#115e59] hover:bg-[#134e4a] active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>Selanjutnya</span>
                <ChevronRight size={18} />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit || isSubmitting}
                className={`flex-2 sm:flex-1 py-3.5 sm:py-4 px-6 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                  canSubmit && !isSubmitting
                    ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-xs cursor-pointer'
                    : 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                }`}
              >
                {isSubmitting ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Save size={18} />
                )}
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : canSubmit
                    ? 'Simpan Hasil Survei'
                    : `Lengkapi Jawaban (${answeredCount}/${visibleQuestions.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </form>

      {/* =========================================================================
          POPUP MODAL: PERSETUJUAN & PERNYATAAN TANGGUNG JAWAB KADER
          ========================================================================= */}
      {consentModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-3xl border border-teal-200 dark:border-teal-800/70 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-200 my-auto">
            {/* Header Dialog */}
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-teal-500/10 text-[#115e59] dark:text-teal-300 border border-teal-500/20 flex items-center justify-center shrink-0">
                <ShieldCheck size={26} />
              </div>
              <div className="flex-1 pr-2">
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                  Pernyataan Tanggung Jawab Data
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Seluruh pertanyaan survei telah terisi. Pastikan data yang diinputkan sesuai sebelum dikirim ke sistem.
                </p>
              </div>
            </div>

            {/* Ringkasan Data Responden */}
            <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-[118px_1fr] sm:grid-cols-[145px_1fr] gap-x-3 gap-y-2.5 text-xs items-start">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Nama Responden</span>
              <span className="font-bold text-slate-900 dark:text-slate-100">{consentModal.formData?.nama || '-'}</span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">NIK</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 break-all">
                {consentModal.formData?.nik || '-'}
              </span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">No. KK</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 break-all">
                {consentModal.formData?.no_kk || '-'}
              </span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">Demografi</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {consentModal.formData?.umur} Tahun ({consentModal.formData?.gender === 'L' ? 'Laki-laki' : 'Perempuan'})
                {consentModal.formData?.birth_date ? ` • Lahir ${consentModal.formData.birth_date}` : ''}
              </span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">Wilayah</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
                RT {consentModal.formData?.rt || '-'} / RW {consentModal.formData?.rw || '-'}, {consentModal.formData?.alamat || '-'}
              </span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">Petugas Surveyor</span>
              <span className="font-semibold text-[#115e59] dark:text-teal-300">
                {surveyorDisplayName} ({userRole?.toUpperCase() || 'KADER'})
              </span>

              <span className="text-slate-500 dark:text-slate-400 font-medium">Status Kuesioner</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>{visibleQuestions.length} Pertanyaan Terisi Lengkap</span>
              </span>
            </div>

            {/* Pakta Pertanggungjawaban / Legalitas */}
            <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="font-bold text-slate-800 dark:text-slate-100">Pernyataan Kader/Surveyor</div>
              <p className="mt-1">
                Data yang diinputkan adalah benar hasil wawancara &amp; observasi langsung di lapangan. Kader/Surveyor bertanggung jawab penuh atas keabsahan, keakuratan, dan validitas data ini dalam sistem SIS-PHS.
              </p>
            </div>

            {/* Checkbox Persetujuan */}
            <label className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentModal.isAgreed}
                onChange={(e) => setConsentModal((prev) => ({ ...prev, isAgreed: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded text-[#115e59] focus:ring-[#115e59] border-slate-300 cursor-pointer shrink-0"
              />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 select-none leading-snug">
                Saya memastikan data yang diinput telah sesuai dan saya bertanggung jawab penuh terhadap data yang dimasukkan.
              </span>
            </label>

            {/* Action Buttons */}
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConsentModal({ isOpen: false, isAgreed: false, formData: null })}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer disabled:opacity-50"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={!consentModal.isAgreed || isSubmitting}
                onClick={handleConfirmedSubmit}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
                  consentModal.isAgreed && !isSubmitting
                    ? 'bg-[#115e59] hover:bg-[#134e4a] text-white shadow-xs cursor-pointer active:scale-98'
                    : 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Konfirmasi & Simpan Survei</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
