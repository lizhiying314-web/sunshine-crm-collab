import type { PlatformOrderItem } from './adminTypes'

function pdfEscape(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function toAsciiCountry(raw: string): string {
  const map: Array<[RegExp, string]> = [
    [/阿联酋/g, 'UAE'],
    [/美国/g, 'USA'],
    [/德国/g, 'Germany'],
    [/加拿大/g, 'Canada'],
    [/波兰/g, 'Poland'],
    [/英国/g, 'UK'],
    [/日本/g, 'Japan'],
    [/韩国/g, 'South Korea'],
    [/印度/g, 'India'],
    [/越南/g, 'Vietnam'],
    [/马来西亚/g, 'Malaysia'],
    [/荷兰/g, 'Netherlands'],
    [/西班牙/g, 'Spain'],
    [/意大利/g, 'Italy'],
    [/法国/g, 'France'],
    [/中国/g, 'China'],
    [/·/g, '-'],
  ]
  let out = raw
  for (const [re, val] of map) out = out.replace(re, val)
  return pdfEscape(out) || 'International'
}

function toAsciiOrderType(orderType: PlatformOrderItem['orderType']): string {
  switch (orderType) {
    case '新签开通':
      return 'New Membership Subscription'
    case '到期续费':
      return 'Membership Annual Renewal'
    case '升级补差':
      return 'Membership Tier Upgrade'
    case '定向授牌':
      return 'Designated Tier Grant'
  }
}

function toAsciiPaymentMethod(method: PlatformOrderItem['paymentMethod']): string {
  switch (method) {
    case '国际电汇 (T/T Wire)':
      return 'International T/T Wire Transfer'
    case 'Stripe 企业信用卡':
      return 'Stripe Corporate Credit Card'
    case 'PayPal 跨境商户':
      return 'PayPal Cross-border Merchant'
    case '人民币对公转账':
      return 'Corporate Bank Transfer (CNY)'
    case '线下展会水单核销':
      return 'Exhibition Bank Slip Verification'
  }
}

function toAsciiPaymentStatus(status: PlatformOrderItem['paymentStatus']): string {
  switch (status) {
    case 'paid':
      return 'PAID'
    case 'pending_verify':
      return 'PENDING VERIFICATION'
    case 'unpaid':
      return 'UNPAID'
    case 'refunded':
      return 'REFUNDED'
    case 'cancelled':
      return 'CANCELLED'
  }
}

function fmtMoney(currency: 'USD' | 'CNY', amount: number): string {
  const code = currency === 'CNY' ? 'CNY ' : 'USD $'
  return `${code}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function buildOrderInvoicePdfBlob(ord: PlatformOrderItem, invoiceNo: string): Blob {
  const ops: string[] = []
  const text = (
    x: number,
    y: number,
    str: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.16, 0.15, 0.14]
  ) => {
    const safe = pdfEscape(str)
    ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${safe}) Tj ET`
    )
  }

  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: [number, number, number]
  ) => {
    ops.push(`q ${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f Q`)
  }

  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rgb: [number, number, number] = [0.85, 0.83, 0.8],
    width = 0.75
  ) => {
    ops.push(`q ${width} w ${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${x1} ${y1} m ${x2} ${y2} l S Q`)
  }

  // Top brand header band
  rect(0, 752, 595, 90, [0.14, 0.13, 0.12])
  rect(0, 748, 595, 4, [0.92, 0.35, 0.05])
  text(44, 804, 'SUNSHINE INTERNATIONAL RECYCLING PLATFORM', 13, true, [1, 1, 1])
  text(44, 784, 'Zhengyang Information · Global Recycling B2B Trade Network', 9.5, false, [0.82, 0.8, 0.77])
  text(406, 802, 'COMMERCIAL INVOICE', 13, true, [0.99, 0.73, 0.45])
  text(406, 784, `Invoice No: ${invoiceNo}`, 9.5, false, [1, 1, 1])

  // Status badge & metadata strip
  rect(44, 672, 507, 56, [0.98, 0.97, 0.96])
  line(44, 728, 551, 728)
  line(44, 672, 551, 672)

  text(58, 709, 'ORDER NUMBER', 8, true, [0.47, 0.44, 0.42])
  text(58, 691, ord.orderNo, 11, true)

  text(205, 709, 'PROFORMA INVOICE (PI)', 8, true, [0.47, 0.44, 0.42])
  text(205, 691, ord.piNumber, 10.5, false)

  text(345, 709, 'ISSUE DATE', 8, true, [0.47, 0.44, 0.42])
  text(345, 691, (ord.paidAt || ord.createdAt).slice(0, 10), 10.5, false)

  text(455, 709, 'PAYMENT STATUS', 8, true, [0.47, 0.44, 0.42])
  text(455, 691, toAsciiPaymentStatus(ord.paymentStatus), 10.5, true, [0.05, 0.48, 0.35])

  // Bill To & Seller columns
  text(44, 642, 'BILL TO (CUSTOMER)', 9, true, [0.92, 0.35, 0.05])
  text(44, 623, ord.companyName, 12, true)
  text(44, 606, `Customer Code: ${ord.companyCode}`, 9.5, false, [0.35, 0.33, 0.31])
  text(44, 590, `Country / Region: ${toAsciiCountry(ord.country)}`, 9.5, false, [0.35, 0.33, 0.31])
  text(44, 574, `Contact Person: ${ord.buyerContactName}`, 9.5, false, [0.35, 0.33, 0.31])
  text(44, 558, `Email: ${ord.buyerContactEmail}`, 9.5, false, [0.35, 0.33, 0.31])

  text(330, 642, 'ISSUER (PLATFORM)', 9, true, [0.92, 0.35, 0.05])
  text(330, 623, 'SUNSHINE Recycling B2B Platform', 11.5, true)
  text(330, 606, 'Zhengyang Information Technology Co., Ltd.', 9.5, false, [0.35, 0.33, 0.31])
  text(330, 590, 'Portal: https://www.sunshinescrap.com', 9.5, false, [0.35, 0.33, 0.31])
  text(330, 574, 'Billing Desk: billing@sunshinescrap.com', 9.5, false, [0.35, 0.33, 0.31])
  text(330, 558, `Currency: ${ord.currency}`, 9.5, false, [0.35, 0.33, 0.31])

  // Item table header
  rect(44, 502, 507, 26, [0.95, 0.94, 0.92])
  line(44, 528, 551, 528)
  line(44, 502, 551, 502)
  text(54, 512, 'SERVICE DESCRIPTION', 8.5, true, [0.35, 0.33, 0.31])
  text(252, 512, 'TIER', 8.5, true, [0.35, 0.33, 0.31])
  text(318, 512, 'TERM', 8.5, true, [0.35, 0.33, 0.31])
  text(372, 512, 'EFFECTIVE PERIOD', 8.5, true, [0.35, 0.33, 0.31])
  text(476, 512, 'AMOUNT', 8.5, true, [0.35, 0.33, 0.31])

  // Item row
  text(54, 476, toAsciiOrderType(ord.orderType), 10, true)
  text(54, 460, `${ord.membershipTier} Membership Service Package`, 9, false, [0.45, 0.43, 0.4])
  text(252, 476, ord.membershipTier, 10, true)
  text(318, 476, `${ord.yearCount} Year(s)`, 10, false)
  text(372, 476, `${ord.periodStart} to ${ord.periodEnd}`, 9, false)
  text(472, 476, fmtMoney(ord.currency, ord.listAmount), 10, true)
  line(44, 444, 551, 444)

  // Totals box
  text(340, 416, 'Subtotal (List Price):', 10, false, [0.4, 0.38, 0.36])
  text(468, 416, fmtMoney(ord.currency, ord.listAmount), 10, false)

  text(340, 396, 'Discount / Adjustment:', 10, false, [0.4, 0.38, 0.36])
  text(
    468,
    396,
    ord.discountAmount > 0 ? `- ${fmtMoney(ord.currency, ord.discountAmount)}` : fmtMoney(ord.currency, 0),
    10,
    false,
    [0.05, 0.48, 0.35]
  )

  line(340, 384, 551, 384, [0.85, 0.83, 0.8], 1)
  rect(334, 348, 217, 30, [1, 0.96, 0.93])
  text(344, 359, `TOTAL PAID (${ord.currency}):`, 10.5, true, [0.16, 0.15, 0.14])
  text(458, 359, fmtMoney(ord.currency, ord.paidAmount), 11.5, true, [0.85, 0.3, 0.04])

  // Payment settlement details box
  rect(44, 224, 507, 94, [0.98, 0.97, 0.96])
  line(44, 318, 551, 318)
  line(44, 224, 551, 224)
  text(58, 298, 'PAYMENT & SETTLEMENT DETAILS', 9, true, [0.92, 0.35, 0.05])
  text(58, 276, `Payment Method: ${toAsciiPaymentMethod(ord.paymentMethod)}`, 9.5, false)
  text(58, 258, `Payment Completed At: ${ord.paidAt || 'Pending Settlement'}`, 9.5, false)
  text(58, 240, `Transaction / Bank Slip Reference: ${ord.transactionRef}`, 9.5, false)

  // Footer
  line(44, 92, 551, 92)
  text(
    44,
    74,
    'This electronic Commercial Invoice is automatically generated by SUNSHINE International Recycling Platform.',
    8.5,
    false,
    [0.5, 0.48, 0.45]
  )
  text(
    44,
    58,
    `Document Ref: ${invoiceNo} | Order: ${ord.orderNo} | Verified Electronic Copy`,
    8.5,
    false,
    [0.5, 0.48, 0.45]
  )

  const streamContent = ops.join('\n')
  const encoder = new TextEncoder()
  const streamBytesLen = encoder.encode(streamContent).length

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytesLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ]

  const chunks: string[] = ['%PDF-1.4\n']
  const offsets: number[] = [0]
  let currentOffset = encoder.encode(chunks[0]).length

  for (const obj of objects) {
    offsets.push(currentOffset)
    chunks.push(obj)
    currentOffset += encoder.encode(obj).length
  }

  const xrefStart = currentOffset
  chunks.push(`xref\n0 ${objects.length + 1}\n`)
  chunks.push('0000000000 65535 f \n')
  for (let i = 1; i < offsets.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  }
  chunks.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  )

  return new Blob([encoder.encode(chunks.join(''))], { type: 'application/pdf' })
}
