import { apiRequest } from '../api'

export async function fetchBuilderData(periodId) {
  const query = periodId ? `?period_id=${periodId}` : ''
  return apiRequest(`/admin/master/survey-builder/data${query}`)
}

export async function saveBuilderQuestion(data) {
  return apiRequest('/admin/master/survey-builder/question', {
    method: 'POST',
    body: data,
  })
}

export async function deleteBuilderItem(itemId) {
  return apiRequest(`/admin/master/survey-builder/item/${itemId}`, {
    method: 'DELETE',
  })
}

export async function saveBuilderSection(data) {
  return apiRequest('/admin/master/survey-builder/section', {
    method: 'POST',
    body: data,
  })
}

export async function deleteBuilderSection(sectionId) {
  return apiRequest(`/admin/master/survey-builder/section/${sectionId}`, {
    method: 'DELETE',
  })
}

export async function reorderBuilderItems(items) {
  return apiRequest('/admin/master/survey-builder/reorder', {
    method: 'PUT',
    body: { items },
  })
}

export async function saveBuilderScoring(data) {
  return apiRequest('/admin/master/survey-builder/scoring', {
    method: 'PUT',
    body: data,
  })
}

export async function duplicateBuilderQuestionnaire(data) {
  return apiRequest('/admin/master/survey-builder/duplicate', {
    method: 'POST',
    body: data,
  })
}

export async function validateBuilderQuestionnaire(questionnaireId) {
  return apiRequest(`/admin/master/survey-builder/validate/${questionnaireId}`)
}

export async function publishBuilderQuestionnaire(questionnaireId) {
  return apiRequest(`/admin/master/survey-builder/publish/${questionnaireId}`, {
    method: 'POST',
  })
}

export async function simulateBuilderScore(data) {
  return apiRequest('/admin/master/survey-builder/simulate', {
    method: 'POST',
    body: data,
  })
}
