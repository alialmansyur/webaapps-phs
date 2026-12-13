function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function getCellType(value) {
  return typeof value === 'number' && Number.isFinite(value) ? 'Number' : 'String'
}

/**
 * Export PHS / PHBS report to multi-tier merged header Excel (.xls)
 * exactly matching the official Health Department format.
 * Dynamically adapts to active age brackets and indicators.
 */
export function exportPHSReportToExcel({
  filename = 'rekap-phs-kabupaten',
  sheetName = 'Rekap PHS',
  ageBrackets = [],
  indicators = [],
  rows = [],
  districtTotalRow = null,
}) {
  // 1. Resolve fallback age brackets if empty
  const activeAgeBrackets = ageBrackets.length > 0 ? ageBrackets : [
    { age: 10, key: 'art_age_10', label: 'Jumlah Individu/ anggota rumah tangga umur ≥ 10 tahun yang disurvei' },
    { age: 15, key: 'art_age_15', label: 'Jumlah Individu/ anggota rumah tangga umur ≥ 15 tahun yang disurvei' },
  ]

  // 2. Resolve fallback indicators if empty
  const activeIndicators = indicators.length > 0 ? indicators : [
    { code: 'IND_BUAH_SAYUR', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang konsumsi buah dan/atau sayur' },
    { code: 'IND_AKTIVITAS_FISIK', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang melakukan aktivitas fisik' },
    { code: 'IND_CUCI_TANGAN', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang mencuci tangan dengan benar' },
    { code: 'IND_MEROKOK', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 10 tahun yang tidak merokok' },
    { code: 'IND_TEKANAN_DARAH', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 15 tahun yang melakukan cek tekanan darah' },
    { code: 'IND_GULA_DARAH', header_label: 'Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ 15 tahun yang melakukan cek gula darah' },
  ]

  const baseColCount = 4 + activeAgeBrackets.length // No, Puskesmas, Desa, Total ART + age brackets
  const indStartIndex = baseColCount + 1
  const indCount = activeIndicators.length
  const statusStartIndex = indStartIndex + indCount

  // HEADER ROW 1
  let headerRow1 = '<Row ss:Height="28">'
  headerRow1 += '<Cell ss:StyleID="HeaderCenter" ss:MergeDown="2"><Data ss:Type="String">No</Data></Cell>'
  headerRow1 += '<Cell ss:StyleID="HeaderCenter" ss:MergeDown="2"><Data ss:Type="String">Puskesmas</Data></Cell>'
  headerRow1 += '<Cell ss:StyleID="HeaderCenter" ss:MergeDown="2"><Data ss:Type="String">Desa</Data></Cell>'
  headerRow1 += '<Cell ss:StyleID="HeaderCenter" ss:MergeDown="2"><Data ss:Type="String">Jumlah Individu/ anggota rumah tangga yang disurvei</Data></Cell>'

  activeAgeBrackets.forEach((bracket) => {
    headerRow1 += `<Cell ss:StyleID="HeaderCenter" ss:MergeDown="2"><Data ss:Type="String">${escapeXml(bracket.label)}</Data></Cell>`
  })

  headerRow1 += `<Cell ss:StyleID="HeaderCenter" ss:MergeAcross="${Math.max(0, indCount - 1)}"><Data ss:Type="String">INDIKATOR</Data></Cell>`
  headerRow1 += `<Cell ss:StyleID="HeaderCenter" ss:MergeAcross="3"><Data ss:Type="String">Status Individu/Anggota Rumah Tangga (ART)</Data></Cell>`
  headerRow1 += '</Row>'

  // HEADER ROW 2
  let headerRow2 = '<Row ss:Height="40">'
  activeIndicators.forEach((ind, index) => {
    const idxAttr = index === 0 ? ` ss:Index="${indStartIndex}"` : ''
    const label = ind.header_label || ind.name || `Indikator ${index + 1}`
    headerRow2 += `<Cell${idxAttr} ss:StyleID="HeaderCenter" ss:MergeDown="1"><Data ss:Type="String">${escapeXml(label)}</Data></Cell>`
  })

  headerRow2 += `<Cell ss:Index="${statusStartIndex}" ss:StyleID="HeaderCenter" ss:MergeAcross="1"><Data ss:Type="String">Sehat</Data></Cell>`
  headerRow2 += `<Cell ss:StyleID="HeaderCenter" ss:MergeAcross="1"><Data ss:Type="String">Tidak Sehat</Data></Cell>`
  headerRow2 += '</Row>'

  // HEADER ROW 3
  let headerRow3 = '<Row ss:Height="22">'
  headerRow3 += `<Cell ss:Index="${statusStartIndex}" ss:StyleID="HeaderCenter"><Data ss:Type="String">(absolut)</Data></Cell>`
  headerRow3 += '<Cell ss:StyleID="HeaderCenter"><Data ss:Type="String">%</Data></Cell>'
  headerRow3 += '<Cell ss:StyleID="HeaderCenter"><Data ss:Type="String">(absolut)</Data></Cell>'
  headerRow3 += '<Cell ss:StyleID="HeaderCenter"><Data ss:Type="String">%</Data></Cell>'
  headerRow3 += '</Row>'

  // DATA ROWS
  const dataRowsXml = rows.map((row, index) => {
    const artTotal = Number(row.artTotal || 0)
    const healthyInd = Number(row.healthyIndividuals || 0)
    const unhealthyInd = Number(row.unhealthyIndividuals || 0)
    const applicable = Number(row.applicableIndividuals || artTotal)

    const healthyPct = applicable > 0 ? (row.iks !== undefined ? Number(row.iks) : Math.round((healthyInd / applicable) * 100)) : 0
    const unhealthyPct = applicable > 0 ? Math.max(0, 100 - healthyPct) : 0

    let cells = ''
    cells += `<Cell ss:StyleID="DataCenter"><Data ss:Type="Number">${index + 1}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataLeft"><Data ss:Type="String">${escapeXml(row.puskesmasName || '-')}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataLeft"><Data ss:Type="String">${escapeXml(row.villageName || '-')}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${artTotal}</Data></Cell>`

    activeAgeBrackets.forEach((bracket) => {
      const val = Number(row[bracket.key] !== undefined ? row[bracket.key] : (bracket.age === 10 ? (row.artAge10 || 0) : (row.artAge15 || 0)))
      cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${val}</Data></Cell>`
    })

    activeIndicators.forEach((ind) => {
      const indData = row.indicators?.[ind.code]
      const healthyCount = Number(indData?.healthy_count ?? row[`ind_${ind.id}_healthy`] ?? 0)
      cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${healthyCount}</Data></Cell>`
    })

    cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${healthyInd}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${healthyPct}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${unhealthyInd}</Data></Cell>`
    cells += `<Cell ss:StyleID="DataNumber"><Data ss:Type="Number">${unhealthyPct}</Data></Cell>`

    return `<Row>${cells}</Row>`
  }).join('')

  // DISTRICT TOTAL ROW
  let totalRowXml = ''
  if (districtTotalRow) {
    const totArt = Number(districtTotalRow.artTotal || 0)
    const totHealthy = Number(districtTotalRow.healthyIndividuals || 0)
    const totUnhealthy = Number(districtTotalRow.unhealthyIndividuals || 0)
    const totIks = Number(districtTotalRow.iks || (totArt > 0 ? Math.round((totHealthy / totArt) * 100) : 0))
    const totUnhealthyPct = totArt > 0 ? Math.max(0, 100 - totIks) : 0

    let totalCells = ''
    totalCells += '<Cell ss:StyleID="TotalCenter" ss:MergeAcross="2"><Data ss:Type="String">TOTAL KABUPATEN</Data></Cell>'
    totalCells += `<Cell ss:Index="4" ss:StyleID="TotalNumber"><Data ss:Type="Number">${totArt}</Data></Cell>`

    activeAgeBrackets.forEach((bracket) => {
      const val = Number(districtTotalRow[bracket.key] !== undefined ? districtTotalRow[bracket.key] : (bracket.age === 10 ? (districtTotalRow.artAge10 || 0) : (districtTotalRow.artAge15 || 0)))
      totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${val}</Data></Cell>`
    })

    activeIndicators.forEach((ind) => {
      const indData = districtTotalRow.indicators?.[ind.code]
      const count = Number(indData?.healthy ?? indData?.healthy_count ?? 0)
      totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${count}</Data></Cell>`
    })

    totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${totHealthy}</Data></Cell>`
    totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${totIks}</Data></Cell>`
    totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${totUnhealthy}</Data></Cell>`
    totalCells += `<Cell ss:StyleID="TotalNumber"><Data ss:Type="Number">${totUnhealthyPct}</Data></Cell>`

    totalRowXml = `<Row ss:Height="24">${totalCells}</Row>`
  }

  const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook
  xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Borders/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#000000"/>
    </Style>
    <Style ss:ID="HeaderCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="DataCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10"/>
    </Style>
    <Style ss:ID="DataLeft">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10"/>
    </Style>
    <Style ss:ID="DataNumber">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="TotalCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#475569"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#475569"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TotalNumber">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#475569"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#475569"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeXml(sheetName)}">
    <Table>
      <Column ss:Width="40"/>
      <Column ss:Width="160"/>
      <Column ss:Width="160"/>
      <Column ss:Width="140"/>
      ${activeAgeBrackets.map(() => '<Column ss:Width="140"/>').join('')}
      ${activeIndicators.map(() => '<Column ss:Width="160"/>').join('')}
      <Column ss:Width="90"/>
      <Column ss:Width="60"/>
      <Column ss:Width="90"/>
      <Column ss:Width="60"/>
      ${headerRow1}
      ${headerRow2}
      ${headerRow3}
      ${dataRowsXml}
      ${totalRowXml}
    </Table>
  </Worksheet>
</Workbook>`

  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.xls') ? filename : `${filename}.xls`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
