import { inr, fmtDate, diffDays } from './format.js'

export function statementFileName(name, today) {
  const safe =
    String(name || 'customer')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'customer'
  return `Statement-${safe}-${today}.pdf`
}

export function normalizePhone(phone) {
  const d = String(phone || '').replace(/\D/g, '')
  if (d.length === 10) return '91' + d
  if (d.length === 12 && d.startsWith('91')) return d
  return d
}

export function waLink(phone, text) {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`
}

export function upiLink(settings, amount, note) {
  const params = new URLSearchParams({
    pa: settings.upi_id,
    pn: settings.business_name,
    am: String(Math.round(amount)),
    cu: 'INR',
    tn: note,
  })
  return 'upi://pay?' + params.toString()
}

function dueLine(dueDate, today, lang) {
  if (dueDate < today) {
    return lang === 'hi'
      ? `${fmtDate(dueDate, 'hi')} ko due tha (${diffDays(dueDate, today)} din late)`
      : `was due on ${fmtDate(dueDate, 'en')} (${diffDays(dueDate, today)} days overdue)`
  }
  return lang === 'hi'
    ? `${fmtDate(dueDate, 'hi')} ko due hai`
    : `is due on ${fmtDate(dueDate, 'en')}`
}

export function billReminderMessage(settings, customer, bill, today, lang = 'en') {
  const pay = upiLink(settings, bill.balance, `${bill.bill_no}`)
  if (lang === 'hi') {
    return [
      `Namaste ${customer.name} ji,`,
      `${settings.business_name} se payment reminder: Bill ${bill.bill_no} ka ${inr(bill.balance)} ${dueLine(bill.due_date, today, 'hi')}.`,
      ``,
      `UPI se pay karein: ${pay}`,
      ``,
      `Payment ho gaya ho to is message ko ignore karein. Dhanyavaad.`,
    ].join('\n')
  }
  return [
    `Hello ${customer.name},`,
    `${settings.business_name} payment reminder: Bill ${bill.bill_no} of ${inr(bill.balance)} ${dueLine(bill.due_date, today, 'en')}.`,
    ``,
    `Pay by UPI: ${pay}`,
    ``,
    `If you have already paid, ignore this message. Thank you.`,
  ].join('\n')
}

export function statementMessage(settings, customer, openBills, today, lang = 'en') {
  const total = openBills.reduce((s, b) => s + b.balance, 0)
  const lines = openBills.map((b) => {
    if (lang === 'hi') {
      const extra =
        b.due_date < today
          ? `due ${fmtDate(b.due_date, 'hi')}, ${diffDays(b.due_date, today)} days overdue`
          : `due ${fmtDate(b.due_date, 'hi')}`
      return `- ${b.bill_no}: ${inr(b.balance)} (${extra})`
    }
    const extra =
      b.due_date < today
        ? `due ${fmtDate(b.due_date, 'en')}, ${diffDays(b.due_date, today)} days overdue`
        : `due ${fmtDate(b.due_date, 'en')}`
    return `- ${b.bill_no}: ${inr(b.balance)} (${extra})`
  })
  const pay = upiLink(settings, total, 'Outstanding payment')
  if (lang === 'hi') {
    return [
      `Namaste ${customer.name} ji,`,
      `${settings.business_name} — aapka outstanding statement:`,
      ``,
      ...lines,
      ``,
      `Total due: ${inr(total)}`,
      `UPI se pay karein: ${pay}`,
      ``,
      `Koi question ho to reply karein. Dhanyavaad.`,
    ].join('\n')
  }
  return [
    `Hello ${customer.name},`,
    `${settings.business_name} — your outstanding account:`,
    ``,
    ...lines,
    ``,
    `Total due: ${inr(total)}`,
    `Pay by UPI: ${pay}`,
    ``,
    `Reply if you have any question. Thank you.`,
  ].join('\n')
}
