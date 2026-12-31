/* ==========================================================================
   05 线索库 — 纯前端 .xlsx / .csv 模板生成与解析引擎（零第三方依赖，保持 7 人零冲突）
   - 模板导出：生成标准 Office Open XML (.xlsx) 文件，Excel / WPS 原生打开无警告
   - 文件导入：支持解析 Excel / WPS 保存的 .xlsx（ZIP + sharedStrings/inlineStr）与 .csv
   ========================================================================== */

export interface ExcelLeadImportRow {
  rowNumber: number
  name: string
  gender: '男' | '女' | '未知'
  companyName: string
  industry: string
  title: string
  country: string
  city: string
  interestedMaterial: string
  email: string
  phone: string
  whatsapp: string
  linkedin: string
  source: '官网' | '展会' | '公开名录' | '历史合规表格' | '社媒'
  campaignOrSession: string
  inviterName: string
  inviterDept: string
  invitedAt: string
  newsSubscribed: boolean
  tags: string[]
}

export const LEAD_EXCEL_HEADERS = [
  '联系人姓名*',
  '性别(男/女/未知)',
  '所属公司*',
  '所属行业',
  '职位',
  '国家/地区',
  '城市',
  '关注品类',
  '工作邮箱',
  '联系电话',
  'WhatsApp',
  'LinkedIn/社媒',
  '首次来源(展会/官网/公开名录/历史合规表格/社媒)',
  '具体场次/渠道明细',
  '邀请人',
  '邀请人部门',
  '邀请时间(YYYY-MM-DD HH:mm)',
  '新闻订阅(是/否)',
  '自定义标签(逗号分隔)',
]

const TEMPLATE_SAMPLE_ROWS: string[][] = [
  [
    'Robert Hayes',
    '男',
    'Mid-Atlantic Copper Recycling LLC',
    '再生金属回收',
    'VP of Sourcing',
    '美国',
    'Baltimore, MD',
    '废铜 / No.1 紫铜线',
    'r.hayes@midatlanticcopper.com',
    '+1-410-555-0172',
    '+1-410-555-0172',
    'linkedin.com/in/robert-hayes-scrap',
    '展会',
    '2026 ISRI 金属回收展 · 名片汇总',
    '肖楠',
    '国际业务一部',
    '2026-12-28 10:30',
    '是',
    '美国废铜, ISRI名片, 重点邀约',
  ],
  [
    'Sofia Navarro',
    '女',
    'EcoPlast Monterrey S.A.',
    '再生塑料加工',
    'Purchasing Manager',
    '墨西哥',
    'Monterrey, NL',
    'HDPE 颗粒 / PET 瓶片',
    's.navarro@ecoplast.mx',
    '+52-81-5550-7740',
    '+52-81-5550-7740',
    '',
    '历史合规表格',
    '2026 拉美再生塑料合规买家名录',
    '肖楠',
    '国际业务一部',
    '2026-12-29 14:00',
    '否',
    '拉美买家, 再生塑料',
  ],
]

// ==================== CRC32 & Minimal ZIP Builder (STORE, method 0) ====================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str)
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function colIndexToLetter(colIdx: number): string {
  let n = colIdx + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

function buildZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.name)
    const data = entry.data
    const crc = crc32(data)

    const local = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true) // UTF-8 filename flag
    lv.setUint16(8, 0, true) // STORE
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true)
    lv.setUint32(22, data.length, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    local.set(nameBytes, 30)

    localParts.push(local, data)

    const central = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(central.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, data.length, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    central.set(nameBytes, 46)

    centralParts.push(central)
    offset += local.length + data.length
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)

  const totalLen = offset + centralSize + eocd.length
  const out = new Uint8Array(totalLen)
  let pos = 0
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}

export function buildLeadTemplateXlsxBytes(): Uint8Array {
  const allRows = [LEAD_EXCEL_HEADERS, ...TEMPLATE_SAMPLE_ROWS]
  const rowsXml = allRows
    .map((row, rIdx) => {
      const cells = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`
          const styleAttr = rIdx === 0 ? ' s="1"' : ''
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`
        })
        .join('')
      return `<row r="${rIdx + 1}">${cells}</row>`
    })
    .join('')

  const colsXml = LEAD_EXCEL_HEADERS.map((_, idx) => {
    const width = idx === 0 || idx === 2 || idx === 8 ? 24 : idx === 12 || idx === 13 ? 28 : 18
    return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
  }).join('')

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="线索导入模板" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEA580C"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`

  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`

  return buildZip([
    { name: '[Content_Types].xml', data: encodeUtf8(contentTypes) },
    { name: '_rels/.rels', data: encodeUtf8(rels) },
    { name: 'xl/workbook.xml', data: encodeUtf8(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: encodeUtf8(workbookRels) },
    { name: 'xl/styles.xml', data: encodeUtf8(styles) },
    { name: 'xl/worksheets/sheet1.xml', data: encodeUtf8(sheet1) },
  ])
}

export function downloadLeadExcelTemplate(): void {
  const bytes = buildLeadTemplateXlsxBytes()
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'SUNSHINE_线索批量导入模板.xlsx'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ==================== .xlsx & .csv Parser ====================
async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持原生 .xlsx 解压，请改用新版 Chrome/Edge 或另存为 .csv 上传')
  }
  const ds = new DecompressionStream('deflate-raw')
  const writer = ds.writable.getWriter()
  void writer.write(new Uint8Array(compressed))
  void writer.close()
  const chunks: Uint8Array[] = []
  const reader = ds.readable.getReader()
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (value) chunks.push(value)
  }
  const total = chunks.reduce((s, c) => s + c.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

async function readZipTextEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  // Find End of Central Directory (EOCD) signature 0x06054b50 from end
  let eocdOffset = -1
  const minPos = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('文件不是有效的 .xlsx（Excel 2007+）格式，请使用提供的 .xlsx 模板或另存为 .xlsx/.csv')
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)
  const decoder = new TextDecoder('utf-8')
  const map = new Map<string, string>()

  let pos = cdOffset
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break
    const method = view.getUint16(pos + 10, true)
    const compSize = view.getUint32(pos + 20, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const localHeaderOffset = view.getUint32(pos + 42, true)
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
    pos += 46 + nameLen + extraLen + commentLen

    if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue

    const localNameLen = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize)

    let plain: Uint8Array
    if (method === 0) {
      plain = rawSlice
    } else if (method === 8) {
      plain = await inflateRaw(rawSlice)
    } else {
      continue
    }
    map.set(name, decoder.decode(plain))
  }
  return map
}

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase()
  let idx = 0
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64)
  }
  return Math.max(0, idx - 1)
}

function parseXlsxXmlToMatrix(entries: Map<string, string>): string[][] {
  const parser = new DOMParser()
  const sharedStrings: string[] = []
  const ssXml = entries.get('xl/sharedStrings.xml')
  if (ssXml) {
    const ssDoc = parser.parseFromString(ssXml, 'application/xml')
    const sis = ssDoc.getElementsByTagName('si')
    for (let i = 0; i < sis.length; i++) {
      const ts = sis[i].getElementsByTagName('t')
      let text = ''
      for (let j = 0; j < ts.length; j++) {
        text += ts[j].textContent || ''
      }
      sharedStrings.push(text)
    }
  }

  // Locate first worksheet
  let sheetXml = entries.get('xl/worksheets/sheet1.xml')
  if (!sheetXml) {
    for (const [k, v] of entries.entries()) {
      if (k.startsWith('xl/worksheets/sheet') && k.endsWith('.xml')) {
        sheetXml = v
        break
      }
    }
  }
  if (!sheetXml) {
    throw new Error('未在 Excel 文件中找到有效的工作表（sheet1）')
  }

  const sheetDoc = parser.parseFromString(sheetXml, 'application/xml')
  const rowNodes = sheetDoc.getElementsByTagName('row')
  const matrix: string[][] = []

  for (let r = 0; r < rowNodes.length; r++) {
    const rowArr: string[] = []
    const cells = rowNodes[r].getElementsByTagName('c')
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]
      const ref = cell.getAttribute('r') || ''
      const colIdx = ref ? colLettersToIndex(ref) : c
      const type = cell.getAttribute('t') || ''
      let val = ''
      if (type === 's') {
        const vNode = cell.getElementsByTagName('v')[0]
        const sIdx = Number(vNode?.textContent || -1)
        val = sIdx >= 0 ? sharedStrings[sIdx] || '' : ''
      } else if (type === 'inlineStr') {
        const ts = cell.getElementsByTagName('t')
        for (let k = 0; k < ts.length; k++) val += ts[k].textContent || ''
      } else {
        const vNode = cell.getElementsByTagName('v')[0]
        val = vNode?.textContent || ''
      }
      while (rowArr.length <= colIdx) rowArr.push('')
      rowArr[colIdx] = val.trim()
    }
    if (rowArr.some((x) => x.trim() !== '')) {
      matrix.push(rowArr)
    }
  }
  return matrix
}

function parseCsvToMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(field.trim())
        field = ''
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && clean[i + 1] === '\n') i++
        row.push(field.trim())
        if (row.some((x) => x !== '')) rows.push(row)
        row = []
        field = ''
      } else {
        field += ch
      }
    }
  }
  row.push(field.trim())
  if (row.some((x) => x !== '')) rows.push(row)
  return rows
}

function normalizeGender(val: string): '男' | '女' | '未知' {
  const v = val.trim().toLowerCase()
  if (v === '男' || v === 'male' || v === 'm') return '男'
  if (v === '女' || v === 'female' || v === 'f') return '女'
  return '未知'
}

function normalizeSource(val: string): ExcelLeadImportRow['source'] {
  const v = val.trim()
  if (v.includes('官网')) return '官网'
  if (v.includes('展会')) return '展会'
  if (v.includes('历史') || v.includes('合规') || v.includes('表格')) return '历史合规表格'
  if (v.includes('社媒') || v.includes('linkedin') || v.includes('whatsapp')) return '社媒'
  if (v.includes('名录')) return '公开名录'
  return '历史合规表格'
}

function normalizeBool(val: string): boolean {
  const v = val.trim().toLowerCase()
  return v === '是' || v === 'yes' || v === 'true' || v === '1' || v === '已订阅'
}

export async function parseLeadExcelFile(file: File): Promise<ExcelLeadImportRow[]> {
  const lowerName = file.name.toLowerCase()
  let matrix: string[][] = []

  if (lowerName.endsWith('.csv')) {
    const text = await file.text()
    matrix = parseCsvToMatrix(text)
  } else if (lowerName.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer()
    const entries = await readZipTextEntries(buf)
    matrix = parseXlsxXmlToMatrix(entries)
  } else {
    throw new Error('仅支持 .xlsx（Excel 2007+）或 .csv 文件，请下载标准模板填写后上传')
  }

  if (matrix.length < 2) {
    throw new Error('表格中未检测到数据行（第 1 行为表头，请从第 2 行开始填写线索数据）')
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase())
  const findCol = (keywords: string[], fallbackIdx: number): number => {
    const idx = headers.findIndex((h) => keywords.some((k) => h.includes(k)))
    return idx >= 0 ? idx : fallbackIdx
  }

  const colMap = {
    name: findCol(['姓名', 'name'], 0),
    gender: findCol(['性别', 'gender'], 1),
    companyName: findCol(['公司', 'company'], 2),
    industry: findCol(['行业', 'industry'], 3),
    title: findCol(['职位', 'title'], 4),
    country: findCol(['国家', 'country'], 5),
    city: findCol(['城市', 'city'], 6),
    material: findCol(['品类', 'material', '废料'], 7),
    email: findCol(['邮箱', 'email'], 8),
    phone: findCol(['电话', 'phone', '手机'], 9),
    whatsapp: findCol(['whatsapp'], 10),
    linkedin: findCol(['linkedin', '社媒'], 11),
    source: findCol(['来源', 'source'], 12),
    campaign: findCol(['场次', '渠道', 'campaign', '展会'], 13),
    inviterName: findCol(['邀请人'], 14),
    inviterDept: findCol(['部门', 'dept'], 15),
    invitedAt: findCol(['邀请时间', '采集时间'], 16),
    newsSub: findCol(['新闻订阅', '订阅'], 17),
    tags: findCol(['标签', 'tag'], 18),
  }

  const getCell = (row: string[], idx: number) => (idx >= 0 && idx < row.length ? (row[idx] || '').trim() : '')

  const results: ExcelLeadImportRow[] = []
  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i]
    const tagsRaw = getCell(row, colMap.tags)
    results.push({
      rowNumber: i + 1,
      name: getCell(row, colMap.name),
      gender: normalizeGender(getCell(row, colMap.gender)),
      companyName: getCell(row, colMap.companyName),
      industry: getCell(row, colMap.industry) || '再生金属回收',
      title: getCell(row, colMap.title) || '采购负责人',
      country: getCell(row, colMap.country) || '美国',
      city: getCell(row, colMap.city) || '-',
      interestedMaterial: getCell(row, colMap.material) || '废铜',
      email: getCell(row, colMap.email),
      phone: getCell(row, colMap.phone),
      whatsapp: getCell(row, colMap.whatsapp),
      linkedin: getCell(row, colMap.linkedin),
      source: normalizeSource(getCell(row, colMap.source)),
      campaignOrSession: getCell(row, colMap.campaign) || 'Excel 批量导入',
      inviterName: getCell(row, colMap.inviterName),
      inviterDept: getCell(row, colMap.inviterDept),
      invitedAt: getCell(row, colMap.invitedAt),
      newsSubscribed: normalizeBool(getCell(row, colMap.newsSub)),
      tags: tagsRaw
        ? tagsRaw
            .split(/[,，、;；]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    })
  }
  return results
}
