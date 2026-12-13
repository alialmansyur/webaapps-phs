import { apiRequest } from '../api'

// Table-based Quick Intervention
export async function fetchCaseTableData(caseId, isMonitoring = false) {
  const endpoint = isMonitoring
    ? `/interventions/cases/${caseId}/table-data`
    : `/kader/interventions/cases/${caseId}/table-data`
  return apiRequest(endpoint)
}

export async function submitQuickResolve(caseId, data, isMonitoring = false) {
  const endpoint = isMonitoring
    ? `/interventions/cases/${caseId}/quick-resolve`
    : `/kader/interventions/cases/${caseId}/quick-resolve`
  return apiRequest(endpoint, {
    method: 'POST',
    body: data,
  })
}


// Kader Inbox Cases
export async function fetchKaderCases(params = {}) {
  const query = new URLSearchParams()
  if (params.tab) query.append('tab', params.tab)
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage)
  if (params.search) query.append('search', params.search)
  if (params.indicatorId) query.append('indicator_id', params.indicatorId)

  return apiRequest(`/kader/interventions/cases?${query.toString()}`)
}

export async function scheduleCase(caseId, data) {
  return apiRequest(`/kader/interventions/cases/${caseId}/schedule`, {
    method: 'POST',
    body: data,
  })
}

export async function recordCaseVisit(caseId, data) {
  return apiRequest(`/kader/interventions/cases/${caseId}/visits`, {
    method: 'POST',
    body: data,
  })
}

export async function fetchReassessForm(caseId) {
  return apiRequest(`/kader/interventions/cases/${caseId}/reassess-form`)
}

export async function submitReassess(caseId, data) {
  return apiRequest(`/kader/interventions/cases/${caseId}/reassess`, {
    method: 'POST',
    body: data,
  })
}

// Unified Monitoring Cases (Admin & Puskesmas)
export async function fetchMonitoringCases(params = {}) {
  const query = new URLSearchParams()
  if (params.tab) query.append('tab', params.tab)
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage)
  if (params.search) query.append('search', params.search)
  if (params.puskesmasId) query.append('puskesmas_id', params.puskesmasId)
  if (params.indicatorId) query.append('indicator_id', params.indicatorId)
  if (params.status) query.append('status', params.status)

  return apiRequest(`/interventions/cases?${query.toString()}`)
}

export async function fetchMonitoringOptions() {
  return apiRequest('/interventions/cases/options')
}

export async function reassignCase(caseId, kaderId) {
  return apiRequest(`/interventions/cases/${caseId}/reassign`, {
    method: 'POST',
    body: { kader_id: kaderId },
  })
}

export async function cancelCase(caseId, reason) {
  return apiRequest(`/interventions/cases/${caseId}/cancel`, {
    method: 'POST',
    body: { reason },
  })
}

export async function reopenCase(caseId) {
  return apiRequest(`/interventions/cases/${caseId}/reopen`, {
    method: 'POST',
  })
}

// Survey Database API
export async function fetchSurveyRecords(params = {}) {
  const query = new URLSearchParams()
  if (params.page) query.append('page', params.page)
  if (params.perPage) query.append('perPage', params.perPage)
  if (params.search) query.append('search', params.search)
  if (params.periodId) query.append('period_id', params.periodId)
  if (params.puskesmasId) query.append('puskesmas_id', params.puskesmasId)
  if (params.healthStatus) query.append('health_status', params.healthStatus)
  if (params.status) query.append('status', params.status)
  if (params.puskesmasValidationStatus) query.append('puskesmas_validation_status', params.puskesmasValidationStatus)
  if (params.dinkesValidationStatus) query.append('dinkes_validation_status', params.dinkesValidationStatus)

  return apiRequest(`/surveys/records?${query.toString()}`)
}

export async function fetchSurveyDatabaseOptions() {
  return apiRequest('/surveys/records/options')
}

export async function fetchSurveyRecordDetail(surveyId) {
  return apiRequest(`/surveys/records/${surveyId}`)
}

export async function voidSurveyRecord(surveyId, reason) {
  return apiRequest(`/surveys/records/${surveyId}/void`, {
    method: 'POST',
    body: { reason },
  })
}

export async function validateSurveyPuskesmas(surveyId, decision, note = '') {
  return apiRequest(`/surveys/records/${surveyId}/validate-puskesmas`, {
    method: 'POST',
    body: { decision, note },
  })
}

export async function validateSurveyDinkes(surveyId, decision, note = '') {
  return apiRequest(`/surveys/records/${surveyId}/validate-dinkes`, {
    method: 'POST',
    body: { decision, note },
  })
}

// Legacy backward-compatibility
export async function fetchInterventions(params = {}) {
  return fetchKaderCases(params)
}

export async function fetchInterventionLog(params = {}) {
  return fetchKaderCases({ ...params, tab: 'riwayat' })
}
