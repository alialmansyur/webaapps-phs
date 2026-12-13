import { apiRequest } from '../api'

// Scoring Configs
export async function fetchScoringConfigs(params = {}) {
  const query = new URLSearchParams()
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage)
  if (params.search) query.append('search', params.search)
  if (params.formulaType) query.append('formulaType', params.formulaType)
  if (params.periodId) query.append('periodId', params.periodId)

  return apiRequest(`/admin/master/scoring-configs?${query.toString()}`)
}

export async function fetchScoringConfigDetail(id) {
  return apiRequest(`/admin/master/scoring-configs/${id}`)
}

export async function createScoringConfig(data) {
  return apiRequest('/admin/master/scoring-configs', {
    method: 'POST',
    body: data,
  })
}

export async function updateScoringConfig(id, data) {
  return apiRequest(`/admin/master/scoring-configs/${id}`, {
    method: 'PUT',
    body: data,
  })
}

export async function deleteScoringConfig(id) {
  return apiRequest(`/admin/master/scoring-configs/${id}`, {
    method: 'DELETE',
  })
}

// Rules
export async function createScoringRule(configId, data) {
  return apiRequest(`/admin/master/scoring-configs/${configId}/rules`, {
    method: 'POST',
    body: data,
  })
}

export async function deleteScoringRule(ruleId) {
  return apiRequest(`/admin/master/scoring-rules/${ruleId}`, {
    method: 'DELETE',
  })
}

// Tiers
export async function createScoringTier(configId, data) {
  return apiRequest(`/admin/master/scoring-configs/${configId}/tiers`, {
    method: 'POST',
    body: data,
  })
}

export async function deleteScoringTier(tierId) {
  return apiRequest(`/admin/master/scoring-tiers/${tierId}`, {
    method: 'DELETE',
  })
}

// Indicators
export async function fetchIndicators(params = {}) {
  const query = new URLSearchParams()
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage || 100)
  if (params.search) query.append('search', params.search)

  return apiRequest(`/admin/master/indicators?${query.toString()}`)
}

// Branching & Dependencies
export async function fetchBranchingDependencies(params = {}) {
  const query = new URLSearchParams()
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage || 20)

  return apiRequest(`/admin/master/question-dependencies?${query.toString()}`)
}

export async function fetchBranchingOptions(params = {}) {
  const query = new URLSearchParams()
  if (params.questionnaireId) query.append('questionnaireId', params.questionnaireId)

  return apiRequest(`/admin/master/question-dependencies/options?${query.toString()}`)
}

export async function createBranchingDependency(data) {
  return apiRequest('/admin/master/question-dependencies', {
    method: 'POST',
    body: data,
  })
}

export async function deleteBranchingDependency(id) {
  return apiRequest(`/admin/master/question-dependencies/${id}`, {
    method: 'DELETE',
  })
}
