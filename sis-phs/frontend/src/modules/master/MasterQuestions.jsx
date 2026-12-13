import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  ClipboardList,
  Eye,
  PencilLine,
  Plus,
  RefreshCcw,
  Trash2,
  GitFork,
  ArrowRight,
  CornerDownRight,
  Check,
  X,
  Lock,
  Unlock,
  Copy,
  Send,
  Play,
  AlertCircle,
  CheckCircle2,
  XCircle,
  MinusCircle,
  HelpCircle,
  Layers,
  Sparkles,
  Info,
  ChevronRight,
  Sliders,
  AlertTriangle,
  GripVertical,
} from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import {
  fetchBuilderData,
  saveBuilderQuestion,
  deleteBuilderItem,
  saveBuilderSection,
  deleteBuilderSection,
  reorderBuilderItems,
  saveBuilderScoring,
  duplicateBuilderQuestionnaire,
  validateBuilderQuestionnaire,
  publishBuilderQuestionnaire,
  simulateBuilderScore,
} from '../../services/api/adminSurveyBuilderApi'
import { toast } from 'react-toastify'

/**
 * Helper to check whether an option is picked by answer string/value.
 * Case-insensitive and normalizes Ya/Tidak / Y/N equivalences.
 */
export const isOptionPicked = (ans, opt, allOptions = []) => {
  if (ans === undefined || ans === null || ans === '' || !opt) return false
  const aStr = String(ans).trim()
  const oLabel = String(opt.label || '').trim()
  const oVal = String(opt.value || '').trim()
  const oId = String(opt.id || '').trim()

  // 1. Direct exact match with option id, label, or value
  if ((oId && aStr === oId) || aStr === oLabel || aStr === oVal) return true

  // 2. Case-insensitive exact match with label or value
  const aUpper = aStr.toUpperCase()
  const lUpper = oLabel.toUpperCase()
  const vUpper = oVal.toUpperCase()
  if (aUpper === lUpper || aUpper === vUpper) return true

  // 3. Disambiguation: Jika opsi lain di pertanyaan ini memiliki exact match pada label/value,
  // maka opsi ini TIDAK boleh ikut terpilih secara fuzzy (mencegah bentrok inverted label/value seperti PHS-207)
  if (Array.isArray(allOptions) && allOptions.length > 0) {
    const hasOtherDirectMatch = allOptions.some((other) => {
      if (other === opt || (other.id && other.id === opt.id)) return false
      const otherLabel = String(other.label || '').trim().toUpperCase()
      const otherVal = String(other.value || '').trim().toUpperCase()
      const otherId = String(other.id || '').trim()
      return aStr === otherId || aUpper === otherLabel || aUpper === otherVal
    })
    if (hasOtherDirectMatch) {
      return false
    }
  }

  // 4. Normalized affirmative / negative match (Hanya jika tidak ada direct match)
  const affirmative = ['Y', 'YA', 'YES', '1', 'TRUE']
  const negative = ['N', 'TIDAK', 'NO', '0', 'FALSE']

  if (affirmative.includes(aUpper)) {
    if (affirmative.includes(lUpper)) return true
    if (!negative.includes(lUpper) && affirmative.includes(vUpper)) return true
  }

  if (negative.includes(aUpper)) {
    if (negative.includes(lUpper)) return true
    if (!affirmative.includes(lUpper) && negative.includes(vUpper)) return true
  }

  return false
}

/**
 * Helper to check whether parent's answer matches branching trigger value.
 * Supports label and value matching, case-insensitivity, and Ya/Tidak equivalences.
 */
export const isTriggerMatched = (tv, parentAns, parent) => {
  if (parentAns === undefined || parentAns === null || parentAns === '') return false
  if (tv === undefined || tv === null || tv === '') return false

  const ansStr = String(parentAns).trim().toUpperCase()
  const tvStr = String(tv).trim().toUpperCase()

  // 1. Direct match with answer string
  if (ansStr === tvStr) return true

  // 2. Find the selected option in parent
  const selectedOpt = parent?.options?.find((o) => isOptionPicked(parentAns, o, parent?.options || []))
  if (selectedOpt) {
    const optLabelUpper = String(selectedOpt.label || '').trim().toUpperCase()
    const optValueUpper = String(selectedOpt.value || '').trim().toUpperCase()
    // Match trigger against the chosen option's label or value
    if (tvStr === optLabelUpper || tvStr === optValueUpper) return true
  }

  return false
}

export default function MasterQuestions() {
  // Tabs: 'questions' | 'scoring' | 'sim'
  const [activeTab, setActiveTab] = useState('questions')
  const [listMode, setListMode] = useState('list') // 'list' | 'flow'
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [filterSectionId, setFilterSectionId] = useState('ALL')

  // Builder Core Data
  const [builderData, setBuilderData] = useState(null)
  const [selectedPeriodId, setSelectedPeriodId] = useState(null)
  const [selectedItemId, setSelectedItemId] = useState(null)

  // Question Editor Form State
  const [editorForm, setEditorForm] = useState({
    item_id: null,
    question_id: null,
    section_id: null,
    parent_item_id: null,
    code: '',
    question_text: '',
    help_text: '',
    input_type: 'single', // 'single' | 'multi' | 'number' | 'text'
    min_age: 0,
    max_age: '',
    is_mandatory: true,
    options: [],
    show_if: [],
  })

  // Matrix Scoring State (Tab 2)
  const [scoringCalcMethod, setScoringCalcMethod] = useState('ALL_OR_NOTHING')
  const [indicatorsState, setIndicatorsState] = useState([])

  // Simulation State (Tab 3)
  const [simAge, setSimAge] = useState(35)
  const [simGender, setSimGender] = useState('L')
  const [simShowHidden, setSimShowHidden] = useState(true)
  const [simAnswers, setSimAnswers] = useState({})
  const [simResult, setSimResult] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)

  // Modals
  const [showSectionModal, setShowSectionModal] = useState(false)
  const [sectionForm, setSectionForm] = useState({ id: null, title: '', description: '' })
  const [showCopyModal, setShowCopyModal] = useState(false)
  const [targetCopyPeriodId, setTargetCopyPeriodId] = useState('')
  const [showPublishModal, setShowPublishModal] = useState(false)
  const [validationResult, setValidationResult] = useState(null)
  const [isValidating, setIsValidating] = useState(false)

  // Question Form Modal
  const [showQuestionModal, setShowQuestionModal] = useState(false)

  // Delete Confirmation Modal
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [itemToDelete, setItemToDelete] = useState(null)

  // Drag & Drop Reordering State (Hanya untuk Pertanyaan Induk)
  const [draggedParentId, setDraggedParentId] = useState(null)
  const [dragOverParentId, setDragOverParentId] = useState(null)
  const [dropPosition, setDropPosition] = useState('before') // 'before' | 'after'
  const [isReordering, setIsReordering] = useState(false)

  // -------------------------------------------------------------
  // Data Loading
  // -------------------------------------------------------------
  const loadBuilder = useCallback(async (periodId = null, selectItemIdAfterLoad = null) => {
    setIsLoading(true)
    try {
      const res = await fetchBuilderData(periodId)
      setBuilderData(res)
      setSelectedPeriodId(res.selected_period?.id)

      // Initialize Scoring tab state
      setScoringCalcMethod(res.scoring_config?.calculation_method || 'ALL_OR_NOTHING')
      setIndicatorsState(res.indicators || [])

      // Auto-select item
      const items = res.questionnaire?.items || []
      if (items.length > 0) {
        let itemToSelect = null
        if (selectItemIdAfterLoad) {
          itemToSelect = items.find((i) => i.item_id === selectItemIdAfterLoad)
        } else if (selectedItemId) {
          itemToSelect = items.find((i) => i.item_id === selectedItemId)
        }
        if (!itemToSelect) {
          itemToSelect = items[0]
        }
        selectItemForEditor(itemToSelect)
      } else {
        resetEditorForm(res.questionnaire?.sections?.[0]?.id)
      }
    } catch (err) {
      toast.error('Gagal memuat data kuesioner: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsLoading(false)
    }
  }, [selectedItemId])

  useEffect(() => {
    loadBuilder(selectedPeriodId)
  }, [selectedPeriodId])

  // Select question item to display in editor
  const selectItemForEditor = (item) => {
    if (!item) return
    setSelectedItemId(item.item_id)

    // Map input_type to friendly label
    const typeMap = { RADIO: 'single', CHECKBOX: 'multi', NUMBER: 'number', TEXT: 'text' }
    const friendlyType = typeMap[item.input_type] || item.input_type || 'single'

    setEditorForm({
      item_id: item.item_id,
      question_id: item.question_id,
      section_id: item.section_id,
      parent_item_id: item.parent_item_id,
      code: item.code || '',
      question_text: item.text || '',
      help_text: item.help_text || '',
      input_type: friendlyType,
      min_age: item.min_age ?? 0,
      max_age: item.max_age ?? '',
      is_mandatory: item.is_mandatory ?? true,
      options: (item.options || []).map((o) => ({
        id: o.id,
        label: o.label,
        value: o.value,
        sort_order: o.sort_order,
      })),
      show_if: item.dependency?.trigger_values || [],
    })
  }

  const resetEditorForm = (defaultSectionId = null) => {
    setSelectedItemId(null)
    const nextCode = `PHS-${((builderData?.questionnaire?.items?.length || 0) + 201)}`
    setEditorForm({
      item_id: null,
      question_id: null,
      section_id: defaultSectionId || builderData?.questionnaire?.sections?.[0]?.id || null,
      parent_item_id: null,
      code: nextCode,
      question_text: '',
      help_text: '',
      input_type: 'single',
      min_age: 0,
      max_age: '',
      is_mandatory: true,
      options: [
        { label: 'Ya', value: 'Y' },
        { label: 'Tidak', value: 'N' },
      ],
      show_if: [],
    })
  }

  // -------------------------------------------------------------
  // Question & Option Handlers
  // -------------------------------------------------------------
  const handleSaveQuestion = async (e) => {
    e?.preventDefault()
    if (!editorForm.question_text.trim()) {
      toast.warning('Pertanyaan wajib diisi.')
      return
    }
    if (!editorForm.code.trim()) {
      toast.warning('Kode pertanyaan wajib diisi.')
      return
    }

    setIsSaving(true)
    try {
      const payload = {
        yearly_questionnaire_id: builderData.questionnaire.id,
        item_id: editorForm.item_id,
        question_id: editorForm.question_id,
        section_id: editorForm.section_id,
        parent_item_id: editorForm.parent_item_id,
        code: editorForm.code,
        question_text: editorForm.question_text,
        help_text: editorForm.help_text,
        input_type: editorForm.input_type,
        min_age: editorForm.min_age === '' ? 0 : Number(editorForm.min_age),
        max_age: editorForm.max_age === '' ? null : Number(editorForm.max_age),
        is_mandatory: editorForm.is_mandatory,
        options: ['single', 'multi'].includes(editorForm.input_type) ? editorForm.options : [],
        show_if: editorForm.parent_item_id ? editorForm.show_if : null,
      }

      const res = await saveBuilderQuestion(payload)
      toast.success(res.message || 'Soal berhasil disimpan.')
      setShowQuestionModal(false)
      await loadBuilder(selectedPeriodId, res.item_id)
    } catch (err) {
      toast.error('Gagal menyimpan soal: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleOpenCreateQuestion = (defaultSectionId = null) => {
    resetEditorForm(defaultSectionId)
    setShowQuestionModal(true)
  }

  const handleOpenEditQuestion = (item) => {
    selectItemForEditor(item)
    setShowQuestionModal(true)
  }

  const handleOpenCreateSubQuestion = (parentItem) => {
    handleCreateSubQuestion(parentItem)
    setShowQuestionModal(true)
  }

  const handleAddOption = () => {
    setEditorForm((prev) => ({
      ...prev,
      options: [...prev.options, { label: `Pilihan ${prev.options.length + 1}`, value: '' }],
    }))
  }

  const handleDeleteOption = (idx) => {
    setEditorForm((prev) => {
      const next = [...prev.options]
      next.splice(idx, 1)
      return { ...prev, options: next }
    })
  }

  const handleOptionChange = (idx, field, val) => {
    setEditorForm((prev) => {
      const next = [...prev.options]
      next[idx] = { ...next[idx], [field]: val }
      return { ...prev, options: next }
    })
  }

  const handleToggleShowIfChip = (val) => {
    setEditorForm((prev) => {
      const current = prev.show_if || []
      const exists = current.includes(val)
      const next = exists ? current.filter((x) => x !== val) : [...current, val]
      return { ...prev, show_if: next }
    })
  }

  const handleCreateSubQuestion = (parentItem) => {
    const parentId = parentItem.item_id
    const childIndex = (builderData?.questionnaire?.items || []).filter(
      (i) => i.parent_item_id === parentId
    ).length + 1
    const childCode = `${parentItem.code}.${childIndex}`

    setSelectedItemId(null)
    setEditorForm({
      item_id: null,
      question_id: null,
      section_id: parentItem.section_id,
      parent_item_id: parentId,
      code: childCode,
      question_text: '',
      help_text: '',
      input_type: 'single',
      min_age: parentItem.min_age,
      max_age: parentItem.max_age || '',
      is_mandatory: true,
      options: [
        { label: 'Ya', value: 'Y' },
        { label: 'Tidak', value: 'N' },
      ],
      show_if: parentItem.options?.[0]?.label ? [parentItem.options[0].label] : [],
    })
  }

  // Trigger delete popup
  const promptDeleteItem = (item) => {
    if (!item) return
    setItemToDelete(item)
    setShowDeleteModal(true)
  }

  // Delete current question loaded in editor
  const handleDeleteCurrentEditorQuestion = () => {
    if (!editorForm.item_id) return
    const item = builderData?.questionnaire?.items?.find(
      (i) => String(i.item_id) === String(editorForm.item_id)
    ) || {
      item_id: editorForm.item_id,
      code: editorForm.code,
      text: editorForm.question_text,
      section_id: editorForm.section_id,
      section_title: (builderData?.questionnaire?.sections || []).find(
        (s) => String(s.id) === String(editorForm.section_id)
      )?.title,
    }
    promptDeleteItem(item)
  }

  // Execute delete item
  const handleConfirmDeleteItem = async () => {
    if (!itemToDelete) return
    setIsDeleting(true)
    try {
      const res = await deleteBuilderItem(itemToDelete.item_id)
      toast.success(res.message || 'Soal berhasil dihapus.')
      setShowDeleteModal(false)
      const deletedItemId = itemToDelete.item_id
      setItemToDelete(null)

      // Reload builder and select another item if the deleted item was currently selected
      const remainingItems = (builderData?.questionnaire?.items || []).filter(
        (i) => i.item_id !== deletedItemId
      )
      const nextItem = remainingItems[0] || null
      await loadBuilder(selectedPeriodId, nextItem?.item_id)
      if (nextItem) {
        selectItemForEditor(nextItem)
      } else {
        resetEditorForm()
      }
    } catch (err) {
      toast.error('Gagal menghapus soal: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsDeleting(false)
    }
  }

  // -------------------------------------------------------------
  // Drag & Drop Handlers (Hanya Pertanyaan Induk yang Dapat Di-Drag)
  // -------------------------------------------------------------
  const handleDragStart = (e, parentId) => {
    if (searchQuery.trim()) return
    setDraggedParentId(parentId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(parentId))
  }

  const handleDragOver = (e, parentId) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (!draggedParentId || draggedParentId === parentId) return

    const rect = e.currentTarget.getBoundingClientRect()
    const offset = e.clientY - rect.top
    const pos = offset > rect.height / 2 ? 'after' : 'before'

    if (dragOverParentId !== parentId || dropPosition !== pos) {
      setDragOverParentId(parentId)
      setDropPosition(pos)
    }
  }

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverParentId(null)
    }
  }

  const handleDragEnd = () => {
    setDraggedParentId(null)
    setDragOverParentId(null)
  }

  const handleDrop = async (e, targetParentId, sectionId) => {
    e.preventDefault()
    const sourceId = draggedParentId || Number(e.dataTransfer.getData('text/plain'))
    setDraggedParentId(null)
    setDragOverParentId(null)

    if (!sourceId || sourceId === targetParentId) return
    await executeReorderParent(sourceId, targetParentId, sectionId, dropPosition)
  }

  const executeReorderParent = async (sourceParentId, targetParentId, sectionId, position = 'before') => {
    if (sourceParentId === targetParentId) return

    const allItems = [...(builderData?.questionnaire?.items || [])]
    const sections = builderData?.questionnaire?.sections || []

    // Ambil semua parent questions di section target
    const secParents = allItems
      .filter((i) => i.section_id === sectionId && !i.parent_item_id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

    const sourceIndex = secParents.findIndex((p) => p.item_id === sourceParentId)
    const targetIndex = secParents.findIndex((p) => p.item_id === targetParentId)

    if (sourceIndex === -1 || targetIndex === -1) return

    // Reorder array parent di section
    const reorderedSecParents = [...secParents]
    const [movedParent] = reorderedSecParents.splice(sourceIndex, 1)

    let insertIndex = reorderedSecParents.findIndex((p) => p.item_id === targetParentId)
    if (position === 'after') {
      insertIndex += 1
    }
    reorderedSecParents.splice(insertIndex, 0, movedParent)

    // Bentuk daftar urutan baru yang utuh untuk seluruh kuesioner
    const newItemsList = []
    let globalSort = 1

    sections.forEach((sec) => {
      const parentsInThisSec = sec.id === sectionId
        ? reorderedSecParents
        : allItems
            .filter((i) => i.section_id === sec.id && !i.parent_item_id)
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

      parentsInThisSec.forEach((parent) => {
        newItemsList.push({
          ...parent,
          sort_order: globalSort++,
        })

        // Sub-pertanyaan otomatis mengikuti parent-nya
        const children = allItems
          .filter((i) => i.parent_item_id === parent.item_id)
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

        children.forEach((child) => {
          newItemsList.push({
            ...child,
            sort_order: globalSort++,
          })
        })
      })
    })

    // Tangani item yang tidak terikat section (jika ada)
    const unsectionedParents = allItems
      .filter((i) => !i.section_id && !i.parent_item_id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

    unsectionedParents.forEach((parent) => {
      newItemsList.push({
        ...parent,
        sort_order: globalSort++,
      })
      const children = allItems
        .filter((i) => i.parent_item_id === parent.item_id)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

      children.forEach((child) => {
        newItemsList.push({
          ...child,
          sort_order: globalSort++,
        })
      })
    })

    // Optimistic local update
    setBuilderData((prev) => ({
      ...prev,
      questionnaire: {
        ...prev.questionnaire,
        items: newItemsList,
      },
    }))

    // Simpan ke backend
    setIsReordering(true)
    try {
      const payload = newItemsList.map((item) => ({
        item_id: item.item_id,
        sort_order: item.sort_order,
        section_id: item.section_id,
        parent_item_id: item.parent_item_id,
      }))
      await reorderBuilderItems(payload)
      toast.success('Urutan pertanyaan berhasil disimpan.')
    } catch (err) {
      toast.error('Gagal memperbarui urutan pertanyaan: ' + (err.message || 'Terjadi kesalahan'))
      loadBuilder(selectedPeriodId)
    } finally {
      setIsReordering(false)
    }
  }

  // -------------------------------------------------------------
  // Section Handlers
  // -------------------------------------------------------------
  const handleSaveSection = async () => {
    if (!sectionForm.title.trim()) {
      toast.warning('Judul bagian wajib diisi.')
      return
    }
    try {
      await saveBuilderSection({
        id: sectionForm.id,
        yearly_questionnaire_id: builderData.questionnaire.id,
        title: sectionForm.title,
        description: sectionForm.description,
      })
      toast.success('Bagian berhasil disimpan.')
      setShowSectionModal(false)
      setSectionForm({ id: null, title: '', description: '' })
      loadBuilder(selectedPeriodId)
    } catch (err) {
      toast.error('Gagal menyimpan bagian: ' + (err.message || 'Terjadi kesalahan'))
    }
  }

  // -------------------------------------------------------------
  // Matrix Scoring Handlers (Tab 2)
  // -------------------------------------------------------------
  const handleSaveScoringMatrix = async () => {
    setIsSaving(true)
    try {
      const payload = {
        scoring_config_id: builderData.scoring_config.id,
        calculation_method: scoringCalcMethod,
        indicators: indicatorsState.map((ind) => ({
          indicator_id: ind.id,
          logic: ind.logic || 'ALL',
          advice_text: ind.advice_text || '',
          conditions: (ind.conditions || []).map((c) => ({
            question_id: c.question_id,
            passing_values: c.passing_values || ['Y'],
            when_not_asked: c.when_not_asked || 'skip',
          })),
        })),
      }
      await saveBuilderScoring(payload)
      toast.success('Matriks skoring berhasil disimpan.')
      loadBuilder(selectedPeriodId)
    } catch (err) {
      toast.error('Gagal menyimpan matriks skoring: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleTogglePassingValue = (indIdx, condIdx, val) => {
    setIndicatorsState((prev) => {
      const next = JSON.parse(JSON.stringify(prev))
      const cond = next[indIdx].conditions[condIdx]
      const current = cond.passing_values || []
      if (current.includes(val)) {
        cond.passing_values = current.filter((x) => x !== val)
      } else {
        cond.passing_values = [...current, val]
      }
      return next
    })
  }

  const handleAddConditionToIndicator = (indIdx, questionId) => {
    if (!questionId) return
    const qItem = (builderData?.questionnaire?.items || []).find((i) => i.question_id === Number(questionId))
    if (!qItem) return

    setIndicatorsState((prev) => {
      const next = JSON.parse(JSON.stringify(prev))
      const currentConds = next[indIdx].conditions || []
      const defaultVal = qItem.options?.[0]?.value || qItem.options?.[0]?.label || 'Y'
      currentConds.push({
        question_id: qItem.question_id,
        question_code: qItem.code,
        question_text: qItem.text,
        passing_values: [defaultVal],
        when_not_asked: 'skip',
      })
      next[indIdx].conditions = currentConds
      return next
    })
  }

  const handleDeleteCondition = (indIdx, condIdx) => {
    setIndicatorsState((prev) => {
      const next = JSON.parse(JSON.stringify(prev))
      next[indIdx].conditions.splice(condIdx, 1)
      return next
    })
  }

  // -------------------------------------------------------------
  // Simulation Handlers (Tab 3) - Sesuai Kuesioner & Matriks Periode Aktif
  // -------------------------------------------------------------
  const handleSimPreset = (presetKey) => {
    if (presetKey === 'reset') {
      setSimAnswers({})
      return
    }

    const items = builderData?.questionnaire?.items || []
    const indicators = indicatorsState || []
    const answers = {}

    // Kumpulkan pemetaan passing value per question_id dari matriks periode aktif
    const passingByQuestionId = {}
    indicators.forEach((ind) => {
      (ind.conditions || []).forEach((c) => {
        if (!passingByQuestionId[c.question_id]) {
          passingByQuestionId[c.question_id] = []
        }
        passingByQuestionId[c.question_id].push(...(c.passing_values || []))
      })
    })

    if (presetKey === 'sehat') {
      setSimAge(35)
      setSimGender('L')

      // 1. Jawab soal induk sesuai matriks passing values periode aktif
      items.filter((i) => !i.parent_item_id).forEach((item) => {
        if (35 < (item.min_age ?? 0)) return
        if (item.max_age && 35 > item.max_age) return

        const opts = item.options || []
        const passVals = passingByQuestionId[item.question_id] || []

        if (passVals.length > 0) {
          const matchedOpt = opts.find((o) =>
            passVals.some(
              (pv) =>
                pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                pv.toUpperCase() === String(o.label || '').toUpperCase()
            )
          )
          if (matchedOpt) {
            answers[item.code] = matchedOpt.label || matchedOpt.value
            return
          }
        }

        // Default: opsi afirmasi positif (YA / nilai pertama)
        const yesOpt = opts.find((o) => isOptionPicked('YA', o, opts)) || opts[0]
        if (yesOpt) {
          answers[item.code] = yesOpt.label || yesOpt.value
        }
      })

      // 2. Jawab sub-soal yang terbuka
      items.filter((i) => i.parent_item_id).forEach((child) => {
        const parent = items.find((i) => i.item_id === child.parent_item_id)
        if (parent && answers[parent.code]) {
          const triggers = child.dependency?.trigger_values || []
          const matches = triggers.some((tv) => isTriggerMatched(tv, answers[parent.code], parent))
          if (matches) {
            const opts = child.options || []
            const passVals = passingByQuestionId[child.question_id] || []
            let picked = null
            if (passVals.length > 0) {
              picked = opts.find((o) =>
                passVals.some(
                  (pv) =>
                    pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                    pv.toUpperCase() === String(o.label || '').toUpperCase()
                )
              )
            }
            if (!picked) {
              picked = opts.find((o) => o.label?.toLowerCase().includes('posyandu') || o.label?.toLowerCase().includes('puskesmas')) || opts[0]
            }
            if (picked) {
              answers[child.code] = picked.label || picked.value
            }
          }
        }
      })

      setSimAnswers(answers)
      return
    }

    if (presetKey === 'tidak_sehat') {
      setSimAge(45)
      setSimGender('L')

      items.filter((i) => !i.parent_item_id).forEach((item, idx) => {
        if (45 < (item.min_age ?? 0)) return
        if (item.max_age && 45 > item.max_age) return

        const opts = item.options || []
        const passVals = passingByQuestionId[item.question_id] || []

        // Sengaja gagalkan soal tensi atau soal pertama
        if (idx === 0 || item.code.includes('201') || item.code.includes('105')) {
          const badOpt = opts.find((o) => !passVals.includes(o.value) && !passVals.includes(o.label)) || opts[opts.length - 1]
          if (badOpt) {
            answers[item.code] = badOpt.label || badOpt.value
            return
          }
        }

        if (passVals.length > 0) {
          const matchedOpt = opts.find((o) =>
            passVals.some(
              (pv) =>
                pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                pv.toUpperCase() === String(o.label || '').toUpperCase()
            )
          )
          if (matchedOpt) {
            answers[item.code] = matchedOpt.label || matchedOpt.value
            return
          }
        }

        const yesOpt = opts.find((o) => isOptionPicked('YA', o, opts)) || opts[0]
        if (yesOpt) answers[item.code] = yesOpt.label || yesOpt.value
      })

      setSimAnswers(answers)
      return
    }

    if (presetKey === 'exsmoker') {
      setSimAge(42)
      setSimGender('L')

      items.filter((i) => !i.parent_item_id).forEach((item) => {
        if (42 < (item.min_age ?? 0)) return
        if (item.max_age && 42 > item.max_age) return

        const opts = item.options || []
        const passVals = passingByQuestionId[item.question_id] || []

        if (item.code.includes('207')) {
          // PHS-207: Tidak merokok aktif -> pilih opsi 'Tidak'
          const noOpt = opts.find((o) => isOptionPicked('Tidak', o, opts)) || opts.find((o) => o.value === 'Y') || opts[1] || opts[0]
          if (noOpt) {
            answers[item.code] = noOpt.label || noOpt.value
            return
          }
        }

        if (passVals.length > 0) {
          const matchedOpt = opts.find((o) =>
            passVals.some(
              (pv) =>
                pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                pv.toUpperCase() === String(o.label || '').toUpperCase()
            )
          )
          if (matchedOpt) {
            answers[item.code] = matchedOpt.label || matchedOpt.value
            return
          }
        }

        const yesOpt = opts.find((o) => isOptionPicked('YA', o, opts)) || opts[0]
        if (yesOpt) answers[item.code] = yesOpt.label || yesOpt.value
      })

      // Sub-soal: PHS-208 (Pernah merokok -> Ya)
      items.filter((i) => i.parent_item_id).forEach((child) => {
        const parent = items.find((i) => i.item_id === child.parent_item_id)
        if (parent && answers[parent.code]) {
          const opts = child.options || []
          if (child.code.includes('208')) {
            const yesOpt = opts.find((o) => isOptionPicked('YA', o, opts)) || opts[0]
            if (yesOpt) answers[child.code] = yesOpt.label || yesOpt.value
            return
          }
          const opt = opts.find((o) => o.label?.toLowerCase().includes('posyandu') || o.label?.toLowerCase().includes('puskesmas')) || opts[0]
          if (opt) answers[child.code] = opt.label || opt.value
        }
      })

      setSimAnswers(answers)
      return
    }

    if (presetKey === 'gd') {
      setSimAge(50)
      setSimGender('L')

      items.filter((i) => !i.parent_item_id).forEach((item) => {
        if (50 < (item.min_age ?? 0)) return
        if (item.max_age && 50 > item.max_age) return

        const opts = item.options || []
        const passVals = passingByQuestionId[item.question_id] || []

        // Soal gula darah (PHS-204 / PHS-205) dibuat gagal / Tidak
        if (item.code.includes('204') || item.code.includes('205')) {
          const badOpt = opts.find((o) => isOptionPicked('Tidak', o, opts)) || opts[opts.length - 1]
          if (badOpt) {
            answers[item.code] = badOpt.label || badOpt.value
            return
          }
        }

        if (passVals.length > 0) {
          const matchedOpt = opts.find((o) =>
            passVals.some(
              (pv) =>
                pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                pv.toUpperCase() === String(o.label || '').toUpperCase()
            )
          )
          if (matchedOpt) {
            answers[item.code] = matchedOpt.label || matchedOpt.value
            return
          }
        }

        const yesOpt = opts.find((o) => isOptionPicked('YA', o, opts)) || opts[0]
        if (yesOpt) answers[item.code] = yesOpt.label || yesOpt.value
      })

      setSimAnswers(answers)
      return
    }

    if (presetKey === 'child') {
      setSimAge(7)
      setSimGender('P')

      items.filter((i) => !i.parent_item_id).forEach((item) => {
        if (7 < (item.min_age ?? 0)) return
        if (item.max_age && 7 > item.max_age) return

        const opts = item.options || []
        const passVals = passingByQuestionId[item.question_id] || []
        if (passVals.length > 0) {
          const matchedOpt = opts.find((o) =>
            passVals.some(
              (pv) =>
                pv.toUpperCase() === String(o.value || '').toUpperCase() ||
                pv.toUpperCase() === String(o.label || '').toUpperCase()
            )
          )
          if (matchedOpt) {
            answers[item.code] = matchedOpt.label || matchedOpt.value
            return
          }
        }

        const opt = opts[0]
        if (opt) answers[item.code] = opt.label || opt.value
      })

      setSimAnswers(answers)
      return
    }
  }

  const handleSimAnswer = (code, optOrVal) => {
    setSimAnswers((prev) => {
      const next = { ...prev }
      const current = next[code]
      const currentItem = (builderData?.questionnaire?.items || []).find((i) => i.code === code)
      const allOpts = currentItem?.options || []

      const val = typeof optOrVal === 'object' && optOrVal !== null
        ? (optOrVal.label || optOrVal.value)
        : optOrVal

      const isCurrentPicked = typeof optOrVal === 'object' && optOrVal !== null
        ? isOptionPicked(current, optOrVal, allOpts)
        : current === val

      if (isCurrentPicked) {
        delete next[code]
      } else {
        next[code] = val
      }

      // Check if any sub-questions depended on this question
      // If the parent answer changed, recursively clear sub-questions that are no longer triggered
      const allItems = builderData?.questionnaire?.items || []
      if (currentItem) {
        const clearDescendants = (parentId) => {
          const children = allItems.filter((i) => i.parent_item_id === parentId)
          children.forEach((child) => {
            const triggers = child.dependency?.trigger_values || []
            const parentCode = allItems.find((i) => i.item_id === parentId)?.code
            const parentAnswer = next[parentCode]
            const parentObj = allItems.find((i) => i.item_id === parentId)
            const stillMatches = parentAnswer && triggers.some((tv) => isTriggerMatched(tv, parentAnswer, parentObj))
            if (!stillMatches) {
              delete next[child.code]
              clearDescendants(child.item_id)
            }
          })
        }
        clearDescendants(currentItem.item_id)
      }

      return next
    })
  }

  // Live simulation execution
  useEffect(() => {
    if (activeTab !== 'sim' || !selectedPeriodId) return

    const runSimulation = async () => {
      setIsSimulating(true)
      try {
        const res = await simulateBuilderScore({
          period_id: selectedPeriodId,
          age: Number(simAge) || 0,
          gender: simGender,
          answers: simAnswers,
        })
        setSimResult(res)
      } catch (err) {
        console.error('Simulate error', err)
      } finally {
        setIsSimulating(false)
      }
    }

    const timer = setTimeout(runSimulation, 250)
    return () => clearTimeout(timer)
  }, [activeTab, selectedPeriodId, simAge, simGender, simAnswers])

  // Helper: check if question is visible in simulation
  const checkSimVisibility = (item) => {
    if (!item) return { visible: false, reason: '' }

    const qAge = Number(simAge) || 0
    if (qAge < (item.min_age ?? 0)) {
      return { visible: false, reason: `usia < ${item.min_age} tahun` }
    }
    if (item.max_age && qAge > item.max_age) {
      return { visible: false, reason: `usia > ${item.max_age} tahun` }
    }

    if (item.parent_item_id) {
      const parent = (builderData?.questionnaire?.items || []).find((i) => i.item_id === item.parent_item_id)
      if (parent) {
        const parentVis = checkSimVisibility(parent)
        if (!parentVis.visible) {
          return { visible: false, reason: `induk ${parent.code} tidak tampil` }
        }
        const triggerVals = item.dependency?.trigger_values || []
        const triggerLabels = triggerVals
          .map((tv) => parent.options?.find((o) => isOptionPicked(tv, o, parent.options || []))?.label || tv)
          .filter((v, i, a) => a.indexOf(v) === i)
        const triggerText = triggerLabels.length > 0 ? triggerLabels.join(' / ') : 'Ya'

        const parentAns = simAnswers[parent.code]

        if (!parentAns) {
          return { visible: false, reason: `tampil jika ${parent.code} = ${triggerText}` }
        }

        if (triggerVals.length > 0) {
          const matches = triggerVals.some((tv) => isTriggerMatched(tv, parentAns, parent))
          if (!matches) {
            return { visible: false, reason: `tampil jika ${parent.code} = ${triggerText}` }
          }
        }
      }
    }

    return { visible: true, reason: '' }
  }

  // -------------------------------------------------------------
  // Validation & Publishing & Duplication
  // -------------------------------------------------------------
  const handleOpenPublishModal = async () => {
    if (!builderData?.questionnaire?.id) return
    setIsValidating(true)
    setShowPublishModal(true)
    try {
      const res = await validateBuilderQuestionnaire(builderData.questionnaire.id)
      setValidationResult(res)
    } catch (err) {
      toast.error('Gagal validasi: ' + err.message)
    } finally {
      setIsValidating(false)
    }
  }

  const handleConfirmPublish = async () => {
    if (!builderData?.questionnaire?.id) return
    try {
      const res = await publishBuilderQuestionnaire(builderData.questionnaire.id)
      toast.success(res.message || 'Kuesioner berhasil diterbitkan!')
      setShowPublishModal(false)
      loadBuilder(selectedPeriodId)
    } catch (err) {
      toast.error('Gagal menerbitkan kuesioner: ' + err.message)
    }
  }

  const handleDuplicateQuestionnaire = async () => {
    if (!targetCopyPeriodId) {
      toast.warning('Pilih periode tujuan.')
      return
    }
    try {
      const res = await duplicateBuilderQuestionnaire({
        source_questionnaire_id: builderData.questionnaire.id,
        target_period_id: Number(targetCopyPeriodId),
      })
      toast.success(res.message || 'Kuesioner berhasil disalin.')
      setShowCopyModal(false)
      setSelectedPeriodId(Number(targetCopyPeriodId))
    } catch (err) {
      toast.error('Gagal menyalin: ' + err.message)
    }
  }

  // -------------------------------------------------------------
  // Derived Outline Data (Urutan Hierarkis Sesuai Section, Soal Induk, dan Sub-soal)
  // -------------------------------------------------------------
  const orderedItems = useMemo(() => {
    if (!builderData?.questionnaire?.items) return []
    const all = [...builderData.questionnaire.items]
    const sections = builderData?.questionnaire?.sections || []

    const result = []

    // Helper walk untuk menyusun induk lalu semua anak sub-soal di bawahnya
    const walk = (item, depth = 0) => {
      result.push({ ...item, depth })
      const children = all
        .filter((i) => i.parent_item_id === item.item_id)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      children.forEach((c) => walk(c, depth + 1))
    }

    if (sections.length > 0) {
      sections.forEach((sec) => {
        const secParents = all
          .filter((i) => i.section_id === sec.id && !i.parent_item_id)
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        secParents.forEach((p) => walk(p, 0))
      })
    }

    // Tangani soal yang belum terikat modul/section
    const unsectioned = all
      .filter((i) => !i.section_id && !i.parent_item_id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    unsectioned.forEach((p) => walk(p, 0))

    return result
  }, [builderData])

  const sectionsWithItems = useMemo(() => {
    if (!builderData?.questionnaire?.sections) return []
    let sections = builderData.questionnaire.sections

    if (filterSectionId !== 'ALL') {
      sections = sections.filter((s) => String(s.id) === String(filterSectionId))
    }

    return sections.map((sec) => {
      let secItems = orderedItems.filter((item) => item.section_id === sec.id)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        secItems = secItems.filter(
          (item) =>
            item.code?.toLowerCase().includes(q) ||
            item.text?.toLowerCase().includes(q)
        )
      }
      return {
        ...sec,
        items: secItems,
      }
    })
  }, [builderData, orderedItems, filterSectionId, searchQuery])

  // -------------------------------------------------------------
  // SKELETON LAYOUT SESUAI TATA LETAK TERBARU
  // -------------------------------------------------------------
  if (isLoading && !builderData) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-slate-700 shrink-0" />
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <div className="h-8 w-60 bg-slate-200 dark:bg-slate-700 rounded-xl" />
                <div className="h-6 w-32 bg-slate-100 dark:bg-slate-800 rounded-full" />
              </div>
              <div className="h-4 w-96 bg-slate-100 dark:bg-slate-800 rounded-md" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="h-11 w-48 bg-slate-200 dark:bg-slate-700 rounded-xl" />
            <div className="h-11 w-44 bg-slate-200 dark:bg-slate-700 rounded-xl" />
            <div className="h-11 w-32 bg-slate-300 dark:bg-slate-600 rounded-xl" />
          </div>
        </div>

        {/* Tab Bar Skeleton */}
        <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-700 pb-2">
          <div className="h-11 w-44 bg-slate-200 dark:bg-slate-700 rounded-xl" />
          <div className="h-11 w-52 bg-slate-100 dark:bg-slate-800 rounded-xl" />
          <div className="h-11 w-36 bg-slate-100 dark:bg-slate-800 rounded-xl" />
        </div>

        {/* Grid 2 Column Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column Skeleton */}
          <div className="lg:col-span-5 master-card-shell p-4 space-y-4">
            <div className="flex items-center gap-2">
              <div className="h-10 flex-1 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="h-10 w-28 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="h-8 w-full bg-slate-100 dark:bg-slate-800 rounded-lg" />
            <div className="h-4 w-40 bg-slate-200 dark:bg-slate-700 rounded-md" />
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-14 bg-slate-100/80 dark:bg-slate-800/80 rounded-xl flex items-center justify-between px-3.5">
                  <div className="flex items-center gap-2.5 flex-1">
                    <div className="h-5 w-12 bg-slate-200 dark:bg-slate-700 rounded-md" />
                    <div className="h-4 w-48 bg-slate-200 dark:bg-slate-700 rounded-md" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="h-5 w-12 bg-slate-200 dark:bg-slate-700 rounded-full" />
                    <div className="h-6 w-6 bg-slate-200 dark:bg-slate-700 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-3 pt-2">
              <div className="h-11 flex-1 bg-slate-200 dark:bg-slate-700 rounded-xl" />
              <div className="h-11 flex-1 bg-slate-200 dark:bg-slate-700 rounded-xl" />
            </div>
          </div>

          {/* Right Column Skeleton */}
          <div className="lg:col-span-7 master-card-shell p-6 space-y-5">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="h-7 w-24 bg-slate-200 dark:bg-slate-700 rounded-lg" />
                <div className="h-4 w-28 bg-slate-100 dark:bg-slate-800 rounded-md" />
              </div>
              <div className="h-10 w-28 bg-slate-200 dark:bg-slate-700 rounded-xl" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-700 rounded-md" />
              <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-28 bg-slate-200 dark:bg-slate-700 rounded-md" />
              <div className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-36 bg-slate-200 dark:bg-slate-700 rounded-md" />
              <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-36 bg-slate-200 dark:bg-slate-700 rounded-md" />
              <div className="h-28 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="flex justify-between items-center pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="h-11 w-28 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="flex gap-3">
                <div className="h-11 w-24 bg-slate-200 dark:bg-slate-700 rounded-xl" />
                <div className="h-11 w-32 bg-slate-300 dark:bg-slate-600 rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const isLocked = builderData?.questionnaire?.is_locked || false
  const surveysCount = builderData?.questionnaire?.surveys_count || 0
  const periods = builderData?.periods || []
  const currentPeriod = builderData?.selected_period || {}

  return (
    <div className="space-y-6">
      {/* =========================================================
          TOP HEADER BAR (1 BARIS: PERIODE | SALIN | TERBITKAN)
          ========================================================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 flex-wrap">
          <div className="master-primary-icon p-2.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-100 shrink-0">
            <ClipboardList size={22} />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">Kuesioner Survei</h2>
            {isLocked ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Terkunci · {surveysCount} survei
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Aktif · belum ada survei
              </span>
            )}
          </div>
        </div>

        {/* Action Controls (1 Baris Sejajar) */}
        <div className="flex items-center gap-3 flex-wrap shrink-0">
          {/* Period Selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Periode:</label>
            <select
              value={selectedPeriodId || ''}
              onChange={(e) => setSelectedPeriodId(Number(e.target.value))}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 shadow-2xs"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.year} — {p.name} {p.is_active ? '(Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="h-6 w-px bg-slate-200 hidden sm:block" />

          <button
            type="button"
            onClick={() => {
              setTargetCopyPeriodId('')
              setShowCopyModal(true)
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            Salin ke periode baru
          </button>

          <button
            type="button"
            onClick={handleOpenPublishModal}
            disabled={isLocked}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl text-white transition-all shadow-xs ${
              isLocked
                ? 'bg-slate-300 cursor-not-allowed text-slate-500'
                : 'bg-teal-800 hover:bg-teal-900 active:scale-[0.98]'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            Terbitkan
          </button>
        </div>
      </div>

      {/* =========================================================
          TAB NAVIGATION (Pertanyaan · Penilaian · Uji Coba)
          ========================================================= */}
      <div className="flex items-center gap-3 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('questions')}
          className={`flex items-center gap-2.5 px-5 py-3.5 text-base font-bold border-b-2 transition-all -mb-px ${
            activeTab === 'questions'
              ? 'border-teal-700 text-teal-900'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Pertanyaan</span>
          <span
            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
              activeTab === 'questions' ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {builderData?.questionnaire?.items?.length || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scoring')}
          className={`flex items-center gap-2.5 px-5 py-3.5 text-base font-bold border-b-2 transition-all -mb-px ${
            activeTab === 'scoring'
              ? 'border-teal-700 text-teal-900'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Penilaian (Matrix)</span>
          <span
            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
              activeTab === 'scoring' ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {indicatorsState.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sim')}
          className={`flex items-center gap-2.5 px-5 py-3.5 text-base font-bold border-b-2 transition-all -mb-px ${
            activeTab === 'sim'
              ? 'border-teal-700 text-teal-900'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Play className="w-4 h-4 text-teal-700" />
          <span>Uji Coba</span>
        </button>
      </div>

      {/* =========================================================
          TAB 1: PERTANYAAN (MODE FULL WIDTH)
          ========================================================= */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          {/* Toolbar: Search, Section Filter, View Toggle, dan Tombol Tambah */}
          <div className="master-card-shell p-4 bg-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Left: Search, Filter Section, View Toggle */}
            <div className="flex items-center gap-3 flex-1 flex-wrap">
              <div className="relative flex-1 min-w-[220px]">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode atau teks pertanyaan..."
                  className="w-full pl-9 pr-8 py-2 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                value={filterSectionId}
                onChange={(e) => setFilterSectionId(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">Semua Bagian ({builderData?.questionnaire?.sections?.length || 0})</option>
                {(builderData?.questionnaire?.sections || []).map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>

              <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => setListMode('list')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    listMode === 'list' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Daftar
                </button>
                <button
                  type="button"
                  onClick={() => setListMode('flow')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    listMode === 'flow' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Peta Alur
                </button>
              </div>
            </div>

            {/* Right: Tombol Tambah Soal & Tambah Bagian */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenCreateQuestion()}
                disabled={isLocked}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs disabled:opacity-50 transition-all"
              >
                <Plus className="w-4 h-4" />
                Tambah Soal Baru
              </button>
              <button
                type="button"
                onClick={() => {
                  setSectionForm({ id: null, title: '', description: '' })
                  setShowSectionModal(true)
                }}
                disabled={isLocked}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 shadow-2xs disabled:opacity-50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Tambah Bagian
              </button>
            </div>
          </div>

          {/* Banner Petunjuk Drag & Drop */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-teal-50/70 border border-teal-100 rounded-xl text-xs text-teal-900 font-medium">
            <div className="flex items-center gap-2.5">
              <GripVertical className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                {searchQuery.trim()
                  ? '⚠️ Mode pencarian aktif. Bersihkan kotak pencarian untuk mengaktifkan drag & drop urutan soal.'
                  : 'Tarik pertanyaan induk (ikon ⠿) untuk mengatur urutan. Sub-pertanyaan terkunci dan otomatis mengikuti induknya.'}
              </span>
            </div>
            {isReordering && (
              <span className="flex items-center gap-1.5 text-xs text-teal-800 font-bold shrink-0">
                <RefreshCcw className="w-3.5 h-3.5 animate-spin" /> Menyimpan urutan...
              </span>
            )}
          </div>

          {/* List Mode View (FULL WIDTH) */}
          {listMode === 'list' && (
            <div className="space-y-4">
              {sectionsWithItems.every((s) => s.items.length === 0) ? (
                <div className="master-card-shell p-12 text-center space-y-3 bg-white">
                  <p className="text-sm font-semibold text-slate-500">Tidak ada pertanyaan yang cocok dengan pencarian.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setFilterSectionId('ALL')
                    }}
                    className="text-xs font-bold text-teal-700 hover:underline"
                  >
                    Reset filter & pencarian
                  </button>
                </div>
              ) : (
                sectionsWithItems.map((sec) => {
                  const parentItems = sec.items.filter((i) => !i.parent_item_id)

                  return (
                    <div key={sec.id} className="master-card-shell p-5 space-y-3 bg-white shadow-xs">
                      {/* Section Header */}
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-teal-700" />
                          <h3 className="font-bold text-slate-800 text-sm">{sec.title}</h3>
                          {sec.description && (
                            <span className="text-xs text-slate-400 font-normal">({sec.description})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {sec.items.length} butir soal ({parentItems.length} induk)
                          </span>
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => handleOpenCreateQuestion(sec.id)}
                              className="text-xs font-bold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-100 transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              Tambah ke bagian ini
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Parent Questions List */}
                      <div className="space-y-2.5">
                        {parentItems.map((parent) => {
                          const isSelected = selectedItemId === parent.item_id
                          const scoredInds = (indicatorsState || []).filter((i) =>
                            (i.conditions || []).some((c) => c.question_id === parent.question_id)
                          )
                          const isDragging = draggedParentId === parent.item_id
                          const isOver = dragOverParentId === parent.item_id
                          const children = sec.items.filter((c) => c.parent_item_id === parent.item_id)

                          return (
                            <div key={parent.item_id} className="space-y-2">
                              {/* Drop Target Indicator Top */}
                              {isOver && dropPosition === 'before' && (
                                <div className="h-1 bg-teal-500 rounded-full animate-pulse mx-2 shadow-xs" />
                              )}

                              {/* INDUK PERTANYAAN (DRAGGABLE) */}
                              <div
                                draggable={!searchQuery.trim()}
                                onDragStart={(e) => handleDragStart(e, parent.item_id)}
                                onDragOver={(e) => handleDragOver(e, parent.item_id)}
                                onDragLeave={handleDragLeave}
                                onDrop={(e) => handleDrop(e, parent.item_id, sec.id)}
                                onDragEnd={handleDragEnd}
                                className={`group relative flex items-center justify-between gap-4 p-4 rounded-xl border transition-all ${
                                  isDragging
                                    ? 'opacity-40 border-dashed border-teal-500 bg-teal-50/50 scale-[0.99]'
                                    : isSelected
                                    ? 'bg-teal-50/70 border-teal-300 shadow-xs'
                                    : 'bg-white hover:bg-slate-50/80 border-slate-200 text-slate-700'
                                }`}
                              >
                                <div className="flex items-start gap-3 flex-1 min-w-0">
                                  {/* Drag Handle */}
                                  <div
                                    className={`p-1 mt-0.5 -ml-1 text-slate-300 group-hover:text-teal-700 transition-colors shrink-0 ${
                                      searchQuery.trim()
                                        ? 'cursor-not-allowed opacity-40'
                                        : 'cursor-grab active:cursor-grabbing'
                                    }`}
                                    title={
                                      searchQuery.trim()
                                        ? 'Drag & drop dinonaktifkan saat mode pencarian aktif'
                                        : 'Tarik pertanyaan induk untuk mengubah urutan'
                                    }
                                  >
                                    <GripVertical size={18} />
                                  </div>

                                  <div className="space-y-1.5 flex-1 min-w-0">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-lg bg-teal-50 text-teal-900 border border-teal-200/60 shrink-0">
                                        {parent.code}
                                      </span>
                                      <span className="text-sm font-bold text-slate-900 leading-snug">
                                        {parent.text}
                                      </span>
                                    </div>

                                    {parent.help_text && (
                                      <p className="text-xs text-slate-500">
                                        {parent.help_text}
                                      </p>
                                    )}

                                    {/* Simplified Metadata (Tanpa Ikon) */}
                                    <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs text-slate-500">
                                      <span className="font-semibold uppercase">{parent.input_type || 'single'}</span>
                                      <span>·</span>
                                      <span>{parent.max_age ? `${parent.min_age}–${parent.max_age} th` : `${parent.min_age}+ th`}</span>
                                      {parent.is_mandatory && (
                                        <>
                                          <span>·</span>
                                          <span className="font-semibold text-amber-700">Wajib</span>
                                        </>
                                      )}
                                      {scoredInds.length > 0 && (
                                        <>
                                          <span>·</span>
                                          <span className="font-semibold text-teal-700">
                                            Dinilai ({scoredInds.map((i) => i.name).join(', ')})
                                          </span>
                                        </>
                                      )}
                                      {children.length > 0 && (
                                        <>
                                          <span>·</span>
                                          <span className="font-semibold text-indigo-700">{children.length} sub-soal</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Right: Action Buttons */}
                                <div className="flex items-center gap-2 shrink-0">
                                  {!isLocked && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCreateSubQuestion(parent)}
                                      className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors shadow-2xs"
                                      title="Tambah sub-pertanyaan di bawah pertanyaan ini"
                                    >
                                      + Sub-soal
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditQuestion(parent)}
                                    className="px-3 py-1.5 text-xs font-bold text-teal-800 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-xl transition-colors shadow-2xs"
                                    title="Ubah butir pertanyaan ini"
                                  >
                                    Ubah
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => promptDeleteItem(parent)}
                                    className="px-2.5 py-1.5 text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-transparent hover:border-rose-100 transition-colors"
                                    title={`Hapus soal ${parent.code}`}
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </div>

                              {/* Drop Target Indicator Bottom */}
                              {isOver && dropPosition === 'after' && (
                                <div className="h-1 bg-teal-500 rounded-full animate-pulse mx-2 shadow-xs" />
                              )}

                              {/* SUB-PERTANYAAN (CHILDREN) */}
                              {children.length > 0 && (
                                <div className="ml-8 pl-4 border-l-2 border-dashed border-indigo-200 space-y-2">
                                  {children.map((kid) => {
                                    const isSelectedKid = selectedItemId === kid.item_id
                                    const kidScoredInds = (indicatorsState || []).filter((i) =>
                                      (i.conditions || []).some((c) => c.question_id === kid.question_id)
                                    )

                                    return (
                                      <div
                                        key={kid.item_id}
                                        draggable={false}
                                        className={`group relative flex items-center justify-between gap-4 p-3.5 rounded-xl border transition-all ${
                                          isSelectedKid
                                            ? 'bg-teal-50/70 border-teal-300 shadow-xs'
                                            : 'bg-slate-50/70 hover:bg-white border-slate-200 text-slate-700'
                                        }`}
                                      >
                                        <div className="flex items-start gap-3 flex-1 min-w-0">
                                          <div className="space-y-1 flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-900 border border-indigo-200/60 shrink-0">
                                                ↳ {kid.code}
                                              </span>
                                              <span className="text-sm font-semibold text-slate-800 leading-snug">
                                                {kid.text}
                                              </span>
                                            </div>

                                            {/* Simplified Sub-Question Metadata (Tanpa Ikon) */}
                                            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                                              {kid.dependency && (
                                                <span className="font-medium text-indigo-700">
                                                  Tampil jika {parent.code} = {kid.dependency.trigger_values?.join(' / ') || 'Ya'}
                                                </span>
                                              )}
                                              {kid.dependency && <span>·</span>}
                                              <span className="font-medium uppercase">
                                                {kid.input_type || 'single'}
                                              </span>
                                              {kidScoredInds.length > 0 && (
                                                <>
                                                  <span>·</span>
                                                  <span className="font-medium text-teal-700">
                                                    Dinilai ({kidScoredInds.map((i) => i.name).join(', ')})
                                                  </span>
                                                </>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        {/* Child Actions */}
                                        <div className="flex items-center gap-2 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEditQuestion(kid)}
                                            className="px-3 py-1.5 text-xs font-bold text-teal-800 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-xl transition-colors shadow-2xs"
                                            title="Ubah sub-pertanyaan ini"
                                          >
                                            Ubah
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => promptDeleteItem(kid)}
                                            className="px-2.5 py-1.5 text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                            title={`Hapus sub-soal ${kid.code}`}
                                          >
                                            Hapus
                                          </button>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {/* Flow Mode View */}
          {listMode === 'flow' && (
            <div className="p-5 master-card-shell bg-white space-y-6">
              {sectionsWithItems.map((sec) => (
                <div key={sec.id} className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                    <Layers className="w-4 h-4 text-teal-700" />
                    <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">{sec.title}</h4>
                  </div>
                  <div className="space-y-3">
                    {sec.items
                      .filter((i) => !i.parent_item_id)
                      .map((parent) => {
                        const children = sec.items.filter((c) => c.parent_item_id === parent.item_id)
                        return (
                          <div key={parent.item_id} className="space-y-2">
                            <div className="p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-4 transition-all">
                              <div>
                                <span className="font-extrabold text-teal-800 font-mono mr-2">{parent.code}:</span>
                                <span className="text-sm font-semibold text-slate-800">{parent.text}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditQuestion(parent)}
                                  className="text-xs font-bold text-teal-800 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-100 transition-colors"
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  onClick={() => promptDeleteItem(parent)}
                                  className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>

                            {children.length > 0 && (
                              <div className="ml-8 pl-4 border-l-2 border-dashed border-indigo-200 space-y-2">
                                {children.map((kid) => (
                                  <div key={kid.item_id} className="space-y-1">
                                    <span className="text-2xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                                      jika {kid.dependency?.trigger_values?.join(' / ') || 'selalu'}
                                    </span>
                                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white flex items-center justify-between gap-4 transition-all">
                                      <div>
                                        <span className="font-extrabold text-indigo-700 font-mono mr-2">{kid.code}:</span>
                                        <span className="text-sm font-semibold text-slate-800">{kid.text}</span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditQuestion(kid)}
                                          className="text-xs font-bold text-teal-800 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 transition-colors"
                                        >
                                          Ubah
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => promptDeleteItem(kid)}
                                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition-colors"
                                        >
                                          <Trash2 size={15} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 2: PENILAIAN (MATRIX) - MODE TABLE
          ========================================================= */}
      {activeTab === 'scoring' && (
        <div className="space-y-6">
          {/* Top Setting Card: Status Individu & Simpan */}
          <div className="master-card-shell p-5 bg-white shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-800">Matriks Penilaian Indikator PHS</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tabel keterkaitan butir pertanyaan kuesioner dengan matriks jawaban seharusnya (kelulusan indikator).
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setScoringCalcMethod('ALL_OR_NOTHING')}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    scoringCalcMethod === 'ALL_OR_NOTHING'
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Sehat jika SEMUA indikator terpenuhi (100%)
                </button>
                <button
                  type="button"
                  onClick={() => setScoringCalcMethod('UNWEIGHTED_RATIO')}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    scoringCalcMethod === 'UNWEIGHTED_RATIO'
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Ambang Persentase…
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveScoringMatrix}
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs disabled:opacity-50 transition-all"
              >
                {isSaving ? (
                  <>
                    <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Matriks</span>
                )}
              </button>
            </div>
          </div>

          {scoringCalcMethod === 'UNWEIGHTED_RATIO' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Mode persentase adalah mode lanjutan (tier skoring). Standar definisi operasional PHS menetapkan status individu
                sehat hanya jika seluruh indikator yang berlaku terpenuhi (100%).
              </span>
            </div>
          )}

          {/* MAIN MATRIX TABLE */}
          <div className="master-card-shell overflow-hidden bg-white shadow-xs border border-slate-200">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700 font-bold text-xs uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-52">Indikator PHS</th>
                    <th className="py-3.5 px-3 w-40">Logika Kelulusan</th>
                    <th className="py-3.5 px-4 min-w-[260px]">Pertanyaan Kuesioner Terkait</th>
                    <th className="py-3.5 px-4 min-w-[240px]">Jawaban Seharusnya (Lulus)</th>
                    <th className="py-3.5 px-3 w-36">Jika Tak Ditanyakan</th>
                    <th className="py-3.5 px-4 min-w-[220px]">Edukasi Jika Tidak Sehat</th>
                    <th className="py-3.5 px-3 text-center w-16">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium">
                  {indicatorsState.map((ind, indIdx) => {
                    const conditions = ind.conditions || []
                    const minAge = Math.min(
                      ...conditions.map((c) => {
                        const q = (builderData?.questionnaire?.items || []).find((i) => i.question_id === c.question_id)
                        return q?.min_age ?? 0
                      }),
                      0
                    )

                    if (conditions.length === 0) {
                      return (
                        <tr key={ind.id} className="hover:bg-slate-50/50">
                          <td className="py-4 px-4 align-top">
                            <span className="font-mono text-2xs font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                              {ind.code}
                            </span>
                            <div className="font-bold text-slate-900 mt-1">{ind.name}</div>
                            <span className="text-2xs text-slate-400">Sasaran: usia ≥ {minAge} th</span>
                          </td>
                          <td className="py-4 px-3 align-top">
                            <select
                              value={ind.logic || 'ALL'}
                              onChange={(e) => {
                                const val = e.target.value
                                setIndicatorsState((prev) => {
                                  const next = [...prev]
                                  next[indIdx] = { ...next[indIdx], logic: val }
                                  return next
                                })
                              }}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-none"
                            >
                              <option value="ALL">Semua Syarat (ALL)</option>
                              <option value="ANY">Salah Satu (ANY)</option>
                            </select>
                          </td>
                          <td colSpan={4} className="py-4 px-4 align-top">
                            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs text-amber-900">
                              <span>Belum ada butir pertanyaan kuesioner yang dihubungkan ke indikator ini.</span>
                              <select
                                onChange={(e) => {
                                  handleAddConditionToIndicator(indIdx, e.target.value)
                                  e.target.value = ''
                                }}
                                defaultValue=""
                                className="bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-xs font-bold text-teal-800"
                              >
                                <option value="" disabled>+ Hubungkan Soal…</option>
                                {(builderData?.questionnaire?.items || []).map((i) => (
                                  <option key={i.question_id} value={i.question_id}>
                                    {i.code} — {i.text.slice(0, 40)}...
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td className="py-4 px-3 text-center align-top text-slate-300">—</td>
                        </tr>
                      )
                    }

                    return conditions.map((cond, condIdx) => {
                      const qItem = (builderData?.questionnaire?.items || []).find(
                        (i) => i.question_id === cond.question_id
                      )

                      return (
                        <tr key={`${ind.id}-${condIdx}`} className="hover:bg-slate-50/60 transition-colors">
                          {/* Kolom Indikator (rowSpan) */}
                          {condIdx === 0 ? (
                            <td rowSpan={conditions.length} className="py-4 px-4 align-top border-r border-slate-100 bg-slate-50/20">
                              <span className="font-mono text-2xs font-extrabold px-2 py-0.5 rounded-md bg-teal-100 text-teal-900">
                                {ind.code}
                              </span>
                              <div className="font-bold text-slate-900 text-sm mt-1">{ind.name}</div>
                              <div className="text-2xs text-slate-500 mt-0.5">Sasaran: usia ≥ {minAge} th</div>

                              <div className="mt-3">
                                <select
                                  onChange={(e) => {
                                    handleAddConditionToIndicator(indIdx, e.target.value)
                                    e.target.value = ''
                                  }}
                                  defaultValue=""
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-2xs font-bold text-teal-800 hover:border-teal-500"
                                >
                                  <option value="" disabled>+ Tambah syarat soal…</option>
                                  {(builderData?.questionnaire?.items || [])
                                    .filter((i) => !(ind.conditions || []).some((c) => c.question_id === i.question_id))
                                    .map((i) => (
                                      <option key={i.question_id} value={i.question_id}>
                                        {i.code} — {i.text.slice(0, 36)}...
                                      </option>
                                    ))}
                                </select>
                              </div>
                            </td>
                          ) : null}

                          {/* Kolom Logika (rowSpan) */}
                          {condIdx === 0 ? (
                            <td rowSpan={conditions.length} className="py-4 px-3 align-top border-r border-slate-100">
                              <select
                                value={ind.logic || 'ALL'}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setIndicatorsState((prev) => {
                                    const next = [...prev]
                                    next[indIdx] = { ...next[indIdx], logic: val }
                                    return next
                                  })
                                }}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
                              >
                                <option value="ALL">Semua Syarat (ALL)</option>
                                <option value="ANY">Salah Satu (ANY)</option>
                              </select>
                            </td>
                          ) : null}

                          {/* Kolom Pertanyaan Kuesioner */}
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-start gap-2">
                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800 shrink-0">
                                {cond.question_code || qItem?.code}
                              </span>
                              <span className="font-medium text-slate-800 text-xs leading-snug">
                                {cond.question_text || qItem?.text}
                              </span>
                            </div>
                          </td>

                          {/* Kolom Jawaban Seharusnya (Lulus / Passing Values) */}
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              {(qItem?.options || []).map((opt) => {
                                const isPassed =
                                  (cond.passing_values || []).includes(opt.value) ||
                                  (cond.passing_values || []).includes(opt.label)
                                return (
                                  <button
                                    key={opt.id || opt.value || opt.label}
                                    type="button"
                                    onClick={() => handleTogglePassingValue(indIdx, condIdx, opt.value || opt.label)}
                                    className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all border ${
                                      isPassed
                                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs ring-1 ring-teal-500/30'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                    title={`Klik untuk ${isPassed ? 'batalkan syarat' : 'jadikan jawaban lulus'}`}
                                  >
                                    {isPassed && '✓ '}
                                    {opt.label}
                                  </button>
                                )
                              })}
                            </div>
                            <span className="text-2xs text-slate-400 mt-1 block">
                              *Klik opsi di atas untuk mengubah kriteria lulus
                            </span>
                          </td>

                          {/* Kolom Jika Tidak Ditanyakan */}
                          <td className="py-3.5 px-3 align-top">
                            {qItem?.parent_item_id ? (
                              <select
                                value={cond.when_not_asked || 'skip'}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setIndicatorsState((prev) => {
                                    const next = JSON.parse(JSON.stringify(prev))
                                    next[indIdx].conditions[condIdx].when_not_asked = val
                                    return next
                                  })
                                }}
                                className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700"
                              >
                                <option value="skip">Abaikan (Lulus)</option>
                                <option value="fail">Tidak Memenuhi (Gagal)</option>
                              </select>
                            ) : (
                              <span className="text-2xs text-slate-400 font-semibold">— (Wajib Ditanyakan)</span>
                            )}
                          </td>

                          {/* Kolom Edukasi (rowSpan) */}
                          {condIdx === 0 ? (
                            <td rowSpan={conditions.length} className="py-3.5 px-4 align-top border-l border-slate-100">
                              <textarea
                                rows={2}
                                value={ind.advice_text || ''}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setIndicatorsState((prev) => {
                                    const next = [...prev]
                                    next[indIdx] = { ...next[indIdx], advice_text: val }
                                    return next
                                  })
                                }}
                                placeholder="Edukasi bagi responden yang tidak sehat..."
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                              />
                            </td>
                          ) : null}

                          {/* Kolom Aksi Hapus Syarat */}
                          <td className="py-3.5 px-3 text-center align-top">
                            <button
                              type="button"
                              onClick={() => handleDeleteCondition(indIdx, condIdx)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Hapus butir soal dari indikator ini"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matrix Preview Table (Kasus Uji Logika Penentuan Status PHS) */}
          <div className="master-card-shell p-6 shadow-xs space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-base font-bold text-slate-800">Pratinjau Matriks Perilaku Hidup Sehat</h3>
              <p className="text-sm text-slate-500">
                Simulasi kasus uji logika penentuan status PHS berdasarkan rule aktif (
                <span className="font-semibold text-emerald-700">Y</span> = Memenuhi,{' '}
                <span className="font-semibold text-rose-700">T</span> = Tidak Memenuhi,{' '}
                <span className="font-semibold text-slate-500">–</span> = Tidak Berlaku).
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                <span><strong className="text-slate-700">AF</strong>: Aktivitas Fisik</span>
                <span><strong className="text-slate-700">CT</strong>: Cuci Tangan</span>
                <span><strong className="text-slate-700">BS</strong>: Buah &amp; Sayur</span>
                <span><strong className="text-slate-700">TM</strong>: Tidak Merokok</span>
                <span><strong className="text-slate-700">TD</strong>: Tekanan Darah</span>
                <span><strong className="text-slate-700">GD</strong>: Gula Darah</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-center border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-bold">
                    <th className="border border-slate-200 px-3 py-3">Kode</th>
                    <th className="border border-slate-200 px-3 py-3">Umur</th>
                    <th className="border border-slate-200 px-3 py-3" title="Aktivitas Fisik">AF</th>
                    <th className="border border-slate-200 px-3 py-3" title="Cuci Tangan">CT</th>
                    <th className="border border-slate-200 px-3 py-3" title="Buah & Sayur">BS</th>
                    <th className="border border-slate-200 px-3 py-3" title="Tidak Merokok">TM</th>
                    <th className="border border-slate-200 px-3 py-3" title="Tekanan Darah">TD</th>
                    <th className="border border-slate-200 px-3 py-3" title="Gula Darah">GD</th>
                    <th className="border border-slate-200 px-4 py-3 text-left">Status yang diharapkan</th>
                    <th className="border border-slate-200 px-4 py-3">Hasil Sistem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium">
                  {(() => {
                    const colToCode = {
                      AF: 'IND_AKTIVITAS_FISIK',
                      CT: 'IND_CUCI_TANGAN',
                      BS: 'IND_BUAH_SAYUR',
                      TM: 'IND_MEROKOK',
                      TD: 'IND_TEKANAN_DARAH',
                      GD: 'IND_GULA_DARAH',
                    }
                    const cols = ['AF', 'CT', 'BS', 'TM', 'TD', 'GD']
                    const testCases = [
                      { kode: 'R-1', umur: 9, vals: { AF: '–', CT: '–', BS: '–', TM: '–', TD: '–', GD: '–' }, expected: 'Tidak dinilai, tidak masuk penyebut' },
                      { kode: 'R-2', umur: 12, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'Y', TD: '–', GD: '–' }, expected: 'PHS' },
                      { kode: 'R-3', umur: 12, vals: { AF: 'Y', CT: 'Y', BS: 'T', TM: 'Y', TD: '–', GD: '–' }, expected: 'Tidak PHS' },
                      { kode: 'R-4', umur: 14, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'Y', TD: '–', GD: '–' }, expected: 'PHS' },
                      { kode: 'R-5', umur: 15, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'Y', TD: 'Y', GD: 'T' }, expected: 'Tidak PHS' },
                      { kode: 'R-6', umur: 40, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'Y', TD: 'Y', GD: 'Y' }, expected: 'PHS' },
                      { kode: 'R-7', umur: 40, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'T', TD: 'Y', GD: 'Y' }, expected: 'Tidak PHS' },
                      { kode: 'R-8', umur: 30, vals: { AF: 'Y', CT: 'Y', BS: 'Y', TM: 'Y', TD: 'T', GD: 'Y' }, expected: 'Tidak PHS' },
                    ]

                    const items = builderData?.questionnaire?.items || []
                    const itemByQuestionId = new Map(items.map((it) => [it.question_id, it]))
                    const indicatorByCode = new Map((indicatorsState || []).map((ind) => [ind.code, ind]))

                    return testCases.map((row) => {
                      let applicableCount = 0
                      let healthyCount = 0

                      cols.forEach((colKey) => {
                        const indCode = colToCode[colKey]
                        const ind = indicatorByCode.get(indCode)
                        if (!ind) return

                        const conditions = ind.conditions || []
                        const ruleResults = []

                        conditions.forEach((cond) => {
                          const qItem = itemByQuestionId.get(cond.question_id)
                          const minAge = Number(qItem?.min_age ?? cond.target_min_age ?? 0)
                          const maxAge = qItem?.max_age ?? cond.target_max_age ?? null

                          if (row.umur < minAge) return
                          if (maxAge !== null && Number(maxAge) > 0 && row.umur > Number(maxAge)) return

                          const cellVal = row.vals[colKey]
                          if (cellVal === '–') {
                            if ((cond.when_not_asked || 'skip').toLowerCase() === 'fail') {
                              ruleResults.push(false)
                            }
                            return
                          }

                          if (cellVal === 'Y') {
                            const passing = Array.isArray(cond.passing_values) && cond.passing_values.length > 0
                              ? cond.passing_values.map((v) => String(v).toUpperCase())
                              : ['Y']
                            ruleResults.push(passing.includes('Y'))
                          } else {
                            ruleResults.push(false)
                          }
                        })

                        if (ruleResults.length > 0) {
                          applicableCount += 1
                          const isIndHealthy = (ind.logic || 'ALL') === 'ANY'
                            ? ruleResults.some(Boolean)
                            : ruleResults.every(Boolean)
                          if (isIndHealthy) healthyCount += 1
                        }
                      })

                      let actualStatus = 'Tidak dinilai, tidak masuk penyebut'
                      if (applicableCount > 0) {
                        if (scoringCalcMethod === 'ALL_OR_NOTHING') {
                          actualStatus = healthyCount === applicableCount ? 'PHS' : 'Tidak PHS'
                        } else {
                          actualStatus = healthyCount === applicableCount ? 'PHS' : 'Tidak PHS'
                        }
                      }

                      const isSuccess = actualStatus === row.expected

                      return (
                        <tr key={row.kode} className="hover:bg-slate-50">
                          <td className="border border-slate-200 px-3 py-2.5 font-bold text-slate-800">{row.kode}</td>
                          <td className="border border-slate-200 px-3 py-2.5 text-slate-700">{row.umur}</td>
                          {cols.map((c) => {
                            const v = row.vals[c]
                            return (
                              <td
                                key={c}
                                className={`border border-slate-200 px-3 py-2.5 font-bold ${
                                  v === 'Y' ? 'text-emerald-700' : v === 'T' ? 'text-rose-700' : 'text-slate-400'
                                }`}
                              >
                                {v}
                              </td>
                            )
                          })}
                          <td className="border border-slate-200 px-4 py-2.5 text-left text-slate-700">
                            {row.expected}
                          </td>
                          <td className="border border-slate-200 px-4 py-2.5">
                            <span
                              title={`Hasil simulasi rule aktif: ${actualStatus}`}
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                                isSuccess
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isSuccess ? 'Berhasil' : `Gagal (${actualStatus})`}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          TAB 3: UJI COBA (Simulation Tester)
          ========================================================= */}
      {activeTab === 'sim' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Simulation Interactive Questions */}
          <div className="lg:col-span-8 master-card-shell shadow-xs flex flex-col">
            {/* Top Simulation Toolbar */}
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                  <span>Usia:</span>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={simAge}
                    onChange={(e) => setSimAge(e.target.value)}
                    className="w-20 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-center font-bold text-slate-800 focus:bg-white"
                  />
                  <span>tahun</span>
                </div>

                <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSimGender('L')}
                    className={`px-3.5 py-1.5 rounded-lg transition-all ${
                      simGender === 'L' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Laki-laki (L)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimGender('P')}
                    className={`px-3.5 py-1.5 rounded-lg transition-all ${
                      simGender === 'P' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Perempuan (P)
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={simShowHidden}
                  onChange={(e) => setSimShowHidden(e.target.checked)}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
                />
                <span>Tampilkan soal tersembunyi</span>
              </label>
            </div>

            {/* Quick Presets Bar */}
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-2.5 text-sm">
              <span className="font-bold text-slate-500 mr-1">Contoh cepat:</span>
              <button
                type="button"
                onClick={() => handleSimPreset('sehat')}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 shadow-2xs"
              >
                Semua sehat
              </button>
              <button
                type="button"
                onClick={() => handleSimPreset('exsmoker')}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 shadow-2xs"
              >
                Mantan perokok
              </button>
              <button
                type="button"
                onClick={() => handleSimPreset('gd')}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 shadow-2xs"
              >
                Tidak cek gula darah
              </button>
              <button
                type="button"
                onClick={() => handleSimPreset('child')}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 shadow-2xs"
              >
                Anak 7 tahun
              </button>
              <button
                type="button"
                onClick={() => handleSimPreset('reset')}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-semibold text-slate-500 hover:text-slate-700 shadow-2xs"
              >
                Kosongkan
              </button>
            </div>

            {/* Questions Form */}
            <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
              {orderedItems.map((item) => {
                const vis = checkSimVisibility(item)
                if (!vis.visible && !simShowHidden) return null

                const currentAns = simAnswers[item.code]
                const parentItem = item.parent_item_id
                  ? (builderData?.questionnaire?.items || []).find((i) => i.item_id === item.parent_item_id)
                  : null

                return (
                  <div
                    key={item.item_id}
                    className={`p-5 transition-all ${
                      item.depth > 0 ? 'pl-8 sm:pl-12 bg-slate-50/50 border-l-4 border-l-teal-600' : ''
                    } ${!vis.visible ? 'opacity-50 bg-slate-100/70' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-teal-800 text-sm font-mono">{item.code}:</span>
                          {parentItem && (
                            <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              Sub-soal: {parentItem.code}
                            </span>
                          )}
                          <span className="text-sm font-bold text-slate-800">{item.text}</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                        {item.min_age}+ th
                      </span>
                    </div>

                    {vis.visible ? (
                      <div className="pt-1">
                        <div className="flex flex-wrap gap-2.5">
                          {item.options?.map((opt) => {
                            const isPicked = isOptionPicked(currentAns, opt, item.options)
                            return (
                              <button
                                key={opt.id || opt.value || opt.label}
                                type="button"
                                onClick={() => handleSimAnswer(item.code, opt)}
                                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all border ${
                                  isPicked
                                    ? 'bg-teal-700 text-white border-teal-700 shadow-xs ring-2 ring-teal-500/30'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {opt.label}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1">
                        <span className="inline-block text-xs font-medium text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/80">
                          Terkunci: {vis.reason}
                        </span>
                        <div className="flex flex-wrap gap-2.5 opacity-40 pointer-events-none">
                          {item.options?.map((opt) => (
                            <button
                              key={opt.id || opt.value || opt.label}
                              type="button"
                              disabled
                              className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Real-time Simulation Results */}
          <div className="lg:col-span-4 master-card-shell p-6 shadow-xs space-y-5 sticky top-6">
            {/* Status Card Banner */}
            {(() => {
              const status = simResult?.status || 'Belum lengkap'
              const isSehat = status === 'SEHAT'
              const isBad = status === 'TIDAK SEHAT'
              const okCount = simResult?.healthy_count ?? 0
              const appCount = simResult?.applicable_count ?? 0

              let cardBg = 'bg-slate-100 text-slate-700 border-slate-200'
              if (isSehat) cardBg = 'bg-emerald-50 text-emerald-800 border-emerald-200'
              if (isBad) cardBg = 'bg-rose-50 text-rose-800 border-rose-200'

              return (
                <div className={`p-5 rounded-2xl border flex items-center justify-between ${cardBg}`}>
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider opacity-75">
                      Status Individu
                    </span>
                    <h3 className="text-2xl font-black tracking-tight mt-0.5">{status}</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black">
                      {okCount}/{appCount}
                    </span>
                    <p className="text-xs font-medium opacity-75">indikator berlaku</p>
                  </div>
                </div>
              )
            })()}

            {/* Indicator Breakdown List */}
            <div className="divide-y divide-slate-100 text-sm">
              {(simResult?.indicators || []).map((indRes) => {
                let icon = <MinusCircle className="w-4 h-4 text-slate-400" />
                let badgeClass = 'text-slate-400'

                if (indRes.status === 'ok') {
                  icon = <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  badgeClass = 'text-emerald-700'
                } else if (indRes.status === 'bad') {
                  icon = <XCircle className="w-4 h-4 text-rose-600" />
                  badgeClass = 'text-rose-700'
                } else if (indRes.status === 'pend') {
                  icon = <HelpCircle className="w-4 h-4 text-amber-500" />
                  badgeClass = 'text-amber-600'
                }

                return (
                  <div key={indRes.indicator_id} className="py-3 flex items-start gap-3">
                    <span className="mt-0.5 shrink-0">{icon}</span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">{indRes.name}</span>
                        <span className="text-xs font-mono text-slate-400">{indRes.code}</span>
                      </div>
                      <p className={`text-xs mt-0.5 font-medium ${badgeClass}`}>{indRes.why}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Automated Pembinaan Advice Block */}
            {simResult?.advice_list?.length > 0 && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900 space-y-2">
                <h5 className="font-bold text-rose-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  Pembinaan otomatis
                </h5>
                <ul className="list-disc list-inside space-y-1 text-xs text-rose-800">
                  {simResult.advice_list.map((adv, aIdx) => (
                    <li key={aIdx}>{adv}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-xs text-slate-400 text-center font-medium">
              Hasil diuji dengan dynamic scoring engine resmi tanpa menyimpan ke database.
            </p>
          </div>
        </div>
      )}

      {/* =========================================================
          MODALS
          ========================================================= */}

      {/* 0. Modal Tambah / Sunting Pertanyaan (Full Mode via Modal) */}
      <Modal
        open={showQuestionModal}
        isOpen={showQuestionModal}
        onClose={() => {
          if (!isSaving) setShowQuestionModal(false)
        }}
        title={
          editorForm.item_id
            ? `Sunting Pertanyaan — ${editorForm.code}`
            : editorForm.parent_item_id
            ? `Tambah Sub-Pertanyaan untuk ${
                (builderData?.questionnaire?.items || []).find((i) => i.item_id === editorForm.parent_item_id)?.code || 'Induk'
              }`
            : 'Tambah Pertanyaan Baru'
        }
        size="xl"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-6">
          {/* Locked Notice */}
          {isLocked && editorForm.item_id && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-start gap-3">
              <Lock size={18} className="text-amber-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold">Kuesioner Terkunci ({surveysCount} survei):</span>{' '}
                Demi melindungi integritas data historis responden, struktur teknis (kode, tipe input, opsi jawaban, percabangan) tidak dapat diubah. Anda tetap dapat menyempurnakan <b>teks pertanyaan</b>, <b>petunjuk kader</b>, dan <b>status wajib</b>.
              </div>
            </div>
          )}

          {/* Sub-soal Parent Info */}
          {editorForm.parent_item_id && (() => {
            const parent = (builderData?.questionnaire?.items || []).find(
              (i) => i.item_id === editorForm.parent_item_id
            )
            return (
              <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-center gap-2.5 text-xs font-semibold text-indigo-900">
                <GitFork size={16} className="text-indigo-600 shrink-0" />
                <span>
                  Sub-pertanyaan ini terikat pada induk <b>{parent?.code}</b>: &ldquo;{parent?.text}&rdquo;
                </span>
              </div>
            )
          })()}

          {/* Row 1: Section, Code, Input Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Bagian / Modul
              </label>
              <select
                disabled={Boolean(isLocked && editorForm.item_id)}
                value={editorForm.section_id || ''}
                onChange={(e) => setEditorForm({ ...editorForm, section_id: Number(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
              >
                {(builderData?.questionnaire?.sections || []).map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Kode Pertanyaan
              </label>
              <input
                type="text"
                disabled={Boolean(isLocked && editorForm.item_id)}
                value={editorForm.code}
                onChange={(e) => setEditorForm({ ...editorForm, code: e.target.value })}
                placeholder="Mis. PHS-01"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-slate-800 focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tipe Jawaban
              </label>
              <select
                disabled={Boolean(isLocked && editorForm.item_id)}
                value={editorForm.input_type}
                onChange={(e) => setEditorForm({ ...editorForm, input_type: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
              >
                <option value="single">Pilihan Tunggal (Radio)</option>
                <option value="multi">Pilihan Ganda (Checkbox)</option>
                <option value="number">Isian Angka (Number)</option>
                <option value="text">Isian Teks Bebas</option>
              </select>
            </div>
          </div>

          {/* Row 2: Pertanyaan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Kalimat Pertanyaan <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={editorForm.question_text}
              onChange={(e) => setEditorForm({ ...editorForm, question_text: e.target.value })}
              placeholder="Tuliskan butir pertanyaan yang ditanyakan oleh kader kepada responden..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          {/* Row 3: Petunjuk Kader */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Petunjuk Kader (Help Text)
            </label>
            <textarea
              rows={2}
              value={editorForm.help_text}
              onChange={(e) => setEditorForm({ ...editorForm, help_text: e.target.value })}
              placeholder="Instruksi khusus bagi kader, batasan interpretasi, atau kriteria pemeriksaan..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm font-normal text-slate-700 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Row 4: Options Manager (untuk Single & Multi) */}
          {['single', 'multi'].includes(editorForm.input_type) && (
            <div className="space-y-3 p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Daftar Pilihan Jawaban
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Label teks dan nilai kode jawaban yang dapat dipilih responden
                  </p>
                </div>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-teal-800 hover:bg-teal-50 shadow-2xs transition-colors"
                  >
                    <Plus size={14} />
                    <span>Tambah Opsi</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {editorForm.options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-400 w-6 text-center">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      disabled={Boolean(isLocked && editorForm.item_id)}
                      value={opt.label}
                      onChange={(e) => handleOptionChange(idx, 'label', e.target.value)}
                      placeholder="Label (Mis. Ya)"
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={Boolean(isLocked && editorForm.item_id)}
                      value={opt.value}
                      onChange={(e) => handleOptionChange(idx, 'value', e.target.value)}
                      placeholder="Kode (Mis. Y)"
                      className="w-28 font-mono bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 text-center focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
                    />
                    {!isLocked && editorForm.options.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(idx)}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                        title="Hapus Opsi"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Row 5: Branching / Percabangan (Khusus Sub-soal) */}
          {editorForm.parent_item_id && (() => {
            const parent = (builderData?.questionnaire?.items || []).find(
              (i) => i.item_id === editorForm.parent_item_id
            )
            const parentOpts = parent?.options || []
            return (
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 uppercase tracking-wider">
                  <GitFork size={15} />
                  <span>Kondisi Muncul (Show If)</span>
                </div>
                <p className="text-xs text-indigo-700">
                  Sub-pertanyaan ini hanya akan muncul kepada responden bila jawaban pada <b>{parent?.code}</b> adalah salah satu dari pilihan di bawah ini:
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {parentOpts.map((opt) => {
                    const isSelected = (editorForm.show_if || []).includes(opt.label) || (editorForm.show_if || []).includes(opt.value)
                    return (
                      <button
                        key={opt.id || opt.value || opt.label}
                        type="button"
                        disabled={Boolean(isLocked && editorForm.item_id)}
                        onClick={() => handleToggleShowIfChip(opt.label)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                          isSelected
                            ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs ring-2 ring-indigo-500/30'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        } disabled:opacity-60 disabled:cursor-not-allowed`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {/* Row 6: Target Usia & Wajib Diisi */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Min Usia (Tahun)
              </label>
              <input
                type="number"
                min="0"
                max="120"
                disabled={Boolean(isLocked && editorForm.item_id)}
                value={editorForm.min_age}
                onChange={(e) => setEditorForm({ ...editorForm, min_age: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 text-center focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Maks Usia (Opsional)
              </label>
              <input
                type="number"
                min="0"
                max="120"
                disabled={Boolean(isLocked && editorForm.item_id)}
                value={editorForm.max_age}
                onChange={(e) => setEditorForm({ ...editorForm, max_age: e.target.value })}
                placeholder="Tanpa batas"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 text-center focus:outline-none disabled:bg-slate-100 disabled:opacity-60"
              />
            </div>

            <div className="sm:pt-5">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editorForm.is_mandatory}
                  onChange={(e) => setEditorForm({ ...editorForm, is_mandatory: e.target.checked })}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
                />
                <span className="text-xs font-bold text-slate-800">
                  Pertanyaan Wajib Dijawab
                </span>
              </label>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setShowQuestionModal(false)}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs disabled:opacity-50 transition-all"
            >
              {isSaving ? (
                <>
                  <RefreshCcw className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Pertanyaan</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* 1. Modal Tambah/Ubah Bagian (Section) */}
      <Modal
        open={showSectionModal}
        isOpen={showSectionModal}
        onClose={() => setShowSectionModal(false)}
        title={sectionForm.id ? 'Ubah Bagian Kuesioner' : 'Tambah Bagian Kuesioner'}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">Judul Bagian</label>
            <input
              type="text"
              value={sectionForm.title}
              onChange={(e) => setSectionForm({ ...sectionForm, title: e.target.value })}
              placeholder="Mis. Pemeriksaan Kesehatan Berkala"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">Deskripsi (Opsional)</label>
            <textarea
              rows={2}
              value={sectionForm.description}
              onChange={(e) => setSectionForm({ ...sectionForm, description: e.target.value })}
              placeholder="Deskripsi ringkas modul pertanyaan..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm text-slate-800 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowSectionModal(false)}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveSection}
              className="px-6 py-2.5 text-sm font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs transition-all"
            >
              Simpan Bagian
            </button>
          </div>
        </div>
      </Modal>

      {/* 2. Modal Salin Kuesioner ke Periode Baru */}
      <Modal
        open={showCopyModal}
        isOpen={showCopyModal}
        onClose={() => setShowCopyModal(false)}
        title="Salin Kuesioner ke Periode Baru"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Menyalin seluruh susunan pertanyaan, sub-soal, aturan percabangan, serta matriks penilaian dari{' '}
            <b className="text-slate-800">{currentPeriod.name || 'berjalan'}</b> ke periode target baru dengan status <b>Draft</b>.
          </p>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">Pilih Periode Target</label>
            <select
              value={targetCopyPeriodId}
              onChange={(e) => setTargetCopyPeriodId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Periode Tujuan --</option>
              {periods
                .filter((p) => p.id !== selectedPeriodId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.year} — {p.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowCopyModal(false)}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDuplicateQuestionnaire}
              className="px-6 py-2.5 text-sm font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs transition-all"
            >
              Salin Sekarang
            </button>
          </div>
        </div>
      </Modal>

      {/* 3. Modal Validasi & Terbitkan */}
      <Modal
        open={showPublishModal}
        isOpen={showPublishModal}
        onClose={() => setShowPublishModal(false)}
        title="Validasi & Terbitkan Kuesioner"
      >
        <div className="space-y-4">
          {isValidating ? (
            <div className="py-8 text-center space-y-2">
              <RefreshCcw className="w-7 h-7 animate-spin text-teal-700 mx-auto" />
              <p className="text-sm text-slate-600 font-semibold">Menjalankan verifikasi otomatis kuesioner...</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                Daftar periksa integritas sistem sebelum kuesioner resmi diaktifkan untuk digunakan oleh kader:
              </p>

              <div className="space-y-2.5">
                {(validationResult?.checks || []).map((chk, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 text-sm ${
                      chk.passed
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50/70 border-rose-200 text-rose-900'
                    }`}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-bold">{chk.title}</div>
                      <div className="text-xs opacity-80 mt-0.5">{chk.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={!validationResult?.valid}
                  onClick={handleConfirmPublish}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-xl shadow-xs disabled:opacity-40 transition-all"
                >
                  Terbitkan Sekarang
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* 4. MODAL KONFIRMASI HAPUS SOAL DENGAN DETAIL LENGKAP */}
      <Modal
        open={showDeleteModal}
        isOpen={showDeleteModal}
        onClose={() => {
          if (!isDeleting) {
            setShowDeleteModal(false)
            setItemToDelete(null)
          }
        }}
        title="Konfirmasi Hapus Soal"
        size="lg"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-black px-2.5 py-0.5 rounded-lg bg-rose-200 text-rose-900">
                  {itemToDelete?.code}
                </span>
                <span className="text-xs font-bold text-slate-500 truncate">
                  {itemToDelete?.section_title ||
                    (builderData?.questionnaire?.sections || []).find((s) => s.id === itemToDelete?.section_id)?.title}
                </span>
              </div>
              <p className="text-base font-bold text-slate-800 leading-snug">
                {itemToDelete?.text}
              </p>
            </div>
          </div>

          <p className="text-sm font-medium text-slate-600 leading-relaxed">
            Apakah Anda yakin ingin menghapus butir pertanyaan ini dari kuesioner periode{' '}
            <b className="text-slate-800">{currentPeriod.name || 'berjalan'}</b>?
          </p>

          {/* Sub-soal warning */}
          {(() => {
            const childCount = (builderData?.questionnaire?.items || []).filter(
              (i) => i.parent_item_id === itemToDelete?.item_id
            ).length
            if (childCount > 0) {
              return (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-900 flex items-center gap-3">
                  <AlertCircle size={20} className="text-amber-700 shrink-0" />
                  <span>
                    Perhatian: Soal ini memiliki <b>{childCount} sub-soal</b>. Relasi percabangan anak akan dilepaskan secara otomatis.
                  </span>
                </div>
              )
            }
            return null
          })()}

          {/* Locked Status Notice */}
          {isLocked && (
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 flex items-start gap-2.5">
              <Lock size={16} className="text-slate-500 shrink-0 mt-0.5" />
              <span>
                <b>Perlindungan Data Historis:</b> Kuesioner berstatus <b>Terkunci ({surveysCount} survei)</b>. Apabila butir pertanyaan ini sudah pernah dijawab pada survei responden, sistem secara otomatis akan <b>menonaktifkannya</b> (bukan menghapus permanen) agar rekam medis survei masa lalu tidak rusak.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                setShowDeleteModal(false)
                setItemToDelete(null)
              }}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDeleteItem}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs disabled:opacity-50 transition-all"
            >
              {isDeleting ? (
                <>
                  <RefreshCcw className="w-4 h-4 animate-spin" />
                  <span>Menghapus...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Ya, Hapus Soal</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
