import PDFDocument from 'pdfkit'

const MARGIN = 40
const PAGE_WIDTH = 595.28
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

// Standard PDF fonts do not have the rupee glyph, so the PDF uses "Rs.".
function money(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100
  const opts = Number.isInteger(v)
    ? { maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  return 'Rs. ' + v.toLocaleString('en-IN', opts)
}

function fmtDate(iso) {
  if (!iso) return '-'
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function diffDays(fromISO, toISO) {
  return Math.round(
    (new Date(toISO + 'T00:00:00') - new Date(fromISO + 'T00:00:00')) / 86400000,
  )
}

const COLUMNS = [
  { key: 'bill_no', label: 'Bill No', width: 88, align: 'left' },
  { key: 'bill_date', label: 'Bill Date', width: 70, align: 'left' },
  { key: 'due_date', label: 'Due Date', width: 70, align: 'left' },
  { key: 'status', label: 'Status', width: 92, align: 'left' },
  { key: 'amount', label: 'Amount', width: 66, align: 'right' },
  { key: 'paid', label: 'Paid', width: 62, align: 'right' },
  { key: 'balance', label: 'Balance', width: 67, align: 'right' },
]

export function buildStatementPdf({ settings, customer, bills, today, outstanding, overdue }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, info: { Title: `Outstanding statement - ${customer.name}` } })
    const chunks = []
    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const openBills = bills
      .filter((b) => b.balance > 0.005)
      .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id)
    const notYetDue = Math.max(0, Math.round((outstanding - overdue) * 100) / 100)

    // ---------- header ----------
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#0f172a').text(settings.business_name || 'Smart Udhar', MARGIN, 40, {
      width: 320,
    })
    const nameBottom = doc.y
    doc.font('Helvetica').fontSize(9).fillColor('#475569')
    if (settings.phone) doc.text(`Phone: ${settings.phone}`, MARGIN, nameBottom + 2, { width: 320 })
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#4338ca')
      .text('OUTSTANDING STATEMENT', 320, 44, { width: CONTENT_WIDTH - 280, align: 'right', characterSpacing: 0.5 })

    let y = Math.max(doc.y, nameBottom + 16, 70)
    doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).lineWidth(1).strokeColor('#cbd5e1').stroke()
    y += 14

    // ---------- customer block ----------
    doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('BILL TO', MARGIN, y)
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text(customer.name, MARGIN, y + 12, { width: 300 })
    doc.font('Helvetica').fontSize(9.5).fillColor('#475569').text(`Phone: ${customer.phone}`, MARGIN, doc.y + 2, { width: 300 })

    const rightX = 330
    doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('Statement date', rightX, y + 2, { width: CONTENT_WIDTH - 290, align: 'right' })
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(fmtDate(today), rightX, y + 14, { width: CONTENT_WIDTH - 290, align: 'right' })
    doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('Total outstanding', rightX, y + 31, { width: CONTENT_WIDTH - 290, align: 'right' })
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(overdue > 0 ? '#b91c1c' : '#0f172a')
      .text(money(outstanding), rightX, y + 43, { width: CONTENT_WIDTH - 290, align: 'right' })

    y = Math.max(doc.y, y + 68) + 10

    // ---------- table ----------
    function drawTableHeader(atY) {
      doc.rect(MARGIN, atY, CONTENT_WIDTH, 22).fill('#f1f5f9')
      let x = MARGIN
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569')
      for (const col of COLUMNS) {
        doc.text(col.label, x + 6, atY + 7, { width: col.width - 12, align: col.align })
        x += col.width
      }
      return atY + 22
    }

    y = drawTableHeader(y)
    const rowHeight = 24

    if (openBills.length === 0) {
      doc.font('Helvetica').fontSize(10).fillColor('#475569').text('No outstanding bills.', MARGIN + 6, y + 10)
      y += rowHeight + 6
    }

    for (const bill of openBills) {
      if (y + rowHeight > doc.page.height - 120) {
        doc.addPage()
        y = drawTableHeader(MARGIN)
      }
      const daysLate = diffDays(bill.due_date, today)
      let statusText
      let statusColor = '#475569'
      if (daysLate > 0) {
        statusText = `${daysLate} days overdue`
        statusColor = '#b91c1c'
      } else if (daysLate === 0) {
        statusText = 'Due today'
        statusColor = '#b45309'
      } else {
        statusText = `Due in ${-daysLate} days`
      }
      const cells = {
        bill_no: bill.bill_no + (bill.note ? '' : ''),
        bill_date: fmtDate(bill.bill_date),
        due_date: fmtDate(bill.due_date),
        status: statusText,
        amount: money(bill.amount),
        paid: money(bill.paid),
        balance: money(bill.balance),
      }
      let x = MARGIN
      for (const col of COLUMNS) {
        const isNum = col.align === 'right'
        doc
          .font(col.key === 'balance' ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9.5)
          .fillColor(col.key === 'status' ? statusColor : '#0f172a')
          .text(cells[col.key], x + 6, y + 7, { width: col.width - 12, align: col.align, lineBreak: false, ellipsis: true })
        x += col.width
      }
      if (bill.note) {
        // second line under the bill number, only if row is still short
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#64748b')
          .text(bill.note, MARGIN + 6, y + 15, { width: COLUMNS[0].width - 12, lineBreak: false, ellipsis: true })
      }
      y += rowHeight
      doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).lineWidth(0.5).strokeColor('#e2e8f0').stroke()
    }

    // ---------- totals ----------
    y += 12
    if (y + 110 > doc.page.height - 40) {
      doc.addPage()
      y = MARGIN + 10
    }
    const labelWidth = 170
    const valueWidth = 105
    const valueX = MARGIN + CONTENT_WIDTH - valueWidth
    const labelX = valueX - labelWidth - 8

    function totalLine(label, value, bold, color) {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 11 : 9.5)
        .fillColor(color || '#0f172a')
      doc.text(label, labelX, y, { width: labelWidth, align: 'right' })
      doc.text(value, valueX, y, { width: valueWidth, align: 'right' })
      y += bold ? 18 : 15
    }

    if (overdue > 0) totalLine('Overdue amount', money(overdue), false, '#b91c1c')
    if (notYetDue > 0) totalLine('Not due yet', money(notYetDue), false, '#475569')
    doc.moveTo(labelX, y - 4).lineTo(MARGIN + CONTENT_WIDTH, y - 4).lineWidth(0.5).strokeColor('#cbd5e1').stroke()
    y += 2
    totalLine('Total outstanding', money(outstanding), true, '#0f172a')

    // ---------- payment note ----------
    y += 12
    if (y + 70 > doc.page.height - 40) {
      doc.addPage()
      y = MARGIN + 10
    }
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 62, 6).fillAndStroke('#f8fafc', '#e2e8f0')
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a')
    if (settings.upi_id) {
      doc.text(`Pay via UPI: ${settings.upi_id}`, MARGIN + 12, y + 12, { width: CONTENT_WIDTH - 24 })
    } else {
      doc.text('Pay by UPI or bank transfer to the account shown on your bill.', MARGIN + 12, y + 12, { width: CONTENT_WIDTH - 24 })
    }
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text(
        'Please ignore this statement if payment has already been made. For any question about a bill, contact us on WhatsApp.',
        MARGIN + 12,
        y + 29,
        { width: CONTENT_WIDTH - 24 },
      )
    y += 76

    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#94a3b8')
      .text(`Generated on ${fmtDate(today)}. This is a statement of account, not a tax invoice.`, MARGIN, Math.min(y, doc.page.height - MARGIN - 12), {
        width: CONTENT_WIDTH,
      })

    doc.end()
  })
}
