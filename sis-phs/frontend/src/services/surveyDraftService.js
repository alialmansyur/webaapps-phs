import { getAuthSession } from './auth'

const DRAFT_STORAGE_KEY = 'sis_phs_kader_survey_drafts'

function getCurrentUserId() {
  const session = getAuthSession()
  return session?.user?.id ?? 'global'
}

function readAllDrafts() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    console.error('Failed to read survey drafts from localStorage:', err)
    return []
  }
}

function writeAllDrafts(drafts) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts))
  } catch (err) {
    console.error('Failed to save survey drafts to localStorage:', err)
  }
}

/**
 * Get all drafts for the active kader user, sorted by most recently updated.
 */
export function getKaderDrafts() {
  const userId = getCurrentUserId()
  const all = readAllDrafts()
  return all
    .filter((d) => String(d.userId) === String(userId))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}

/**
 * Get a specific draft by its ID.
 */
export function getDraftById(draftId) {
  if (!draftId) return null
  const all = readAllDrafts()
  return all.find((d) => String(d.id) === String(draftId)) || null
}

/**
 * Save or update a survey draft locally.
 */
export function saveSurveyDraft(draftData) {
  const userId = getCurrentUserId()
  const all = readAllDrafts()

  const now = new Date().toISOString()
  const draftId = draftData.id || `draft_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`

  const existingIndex = all.findIndex((d) => String(d.id) === String(draftId))

  const newDraft = {
    ...draftData,
    id: draftId,
    userId,
    updatedAt: now,
    createdAt: existingIndex !== -1 ? all[existingIndex].createdAt : now,
  }

  if (existingIndex !== -1) {
    all[existingIndex] = newDraft
  } else {
    all.unshift(newDraft)
  }

  writeAllDrafts(all)
  return newDraft
}

/**
 * Delete a draft by its ID.
 */
export function deleteSurveyDraft(draftId) {
  if (!draftId) return
  const all = readAllDrafts()
  const filtered = all.filter((d) => String(d.id) !== String(draftId))
  writeAllDrafts(filtered)
}

/**
 * Remove draft when survey is successfully submitted to the server.
 */
export function removeSurveyDraftOnSubmit(draftId) {
  if (!draftId) return
  deleteSurveyDraft(draftId)
}
