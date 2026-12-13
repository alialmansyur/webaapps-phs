import { apiRequest } from './api'

function withQuery(path, params = {}) {
  const searchParams = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value === '' || value === null || value === undefined) return
    searchParams.set(key, String(value))
  })

  const query = searchParams.toString()
  return query ? `${path}?${query}` : path
}

export async function fetchKaderOperationalOptions({ districtId = '' } = {}) {
  try {
    const districtsResponse = await apiRequest('/lookups/districts').catch(() => ({ data: [] }))
    const districts = districtsResponse?.data || []

    const effectiveDistrictId = districtId || (districts.length > 0 ? districts[0].id : '')
    
    let villages = []
    try {
      const villagesResponse = await apiRequest(
        withQuery('/lookups/villages', { district_id: effectiveDistrictId || undefined })
      )
      villages = villagesResponse?.data || []
    } catch {
      villages = []
    }

    return {
      districts,
      villages,
      validationStatuses: [
        { value: 'SUBMITTED', label: 'Terkirim (Submitted)' },
        { value: 'VOID', label: 'Dibatalkan (VOID)' },
      ],
      interventionStatuses: [
        { value: 'OPEN', label: 'Belum Terjadwal' },
        { value: 'SCHEDULED', label: 'Terjadwal' },
        { value: 'AWAITING_REASSESSMENT', label: 'Menunggu Penilaian Ulang' },
        { value: 'RESOLVED', label: 'Tuntas (Sehat)' },
        { value: 'CANCELLED', label: 'Dibatalkan' },
      ],
    }
  } catch (error) {
    console.error('Failed to load operational lookup options', error)
    return {
      districts: [],
      villages: [],
      validationStatuses: [],
      interventionStatuses: [],
    }
  }
}
