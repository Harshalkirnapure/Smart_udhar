export const inr = (n) =>
  '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })

const MONTHS_HI = [
  'जनवरी',
  'फ़रवरी',
  'मार्च',
  'अप्रैल',
  'मई',
  'जून',
  'जुलाई',
  'अगस्त',
  'सितंबर',
  'अक्टूबर',
  'नवंबर',
  'दिसंबर',
]

export function fmtDate(iso, lang = 'en') {
  if (!iso) return '—'
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return '—'
  if (lang === 'hi') return `${d.getDate()} ${MONTHS_HI[d.getMonth()]} ${d.getFullYear()}`
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function fmtDateTime(iso, lang = 'en') {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  if (lang === 'hi') {
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return `${d.getDate()} ${MONTHS_HI[d.getMonth()]}, ${hh}:${mm}`
  }
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function diffDays(fromISO, toISO) {
  return Math.round(
    (new Date(toISO + 'T00:00:00') - new Date(fromISO + 'T00:00:00')) / 86400000,
  )
}

export const todayISO = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export const addDaysISO = (iso, n) => {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function billStatus(bill, today) {
  if (bill.balance <= 0.005) return 'paid'
  if (bill.due_date < today) return 'overdue'
  if (diffDays(today, bill.due_date) <= 3) return 'due soon'
  return 'upcoming'
}

export const statusClass = {
  overdue: 'bg-red-50 text-red-700 ring-red-200',
  'due soon': 'bg-amber-50 text-amber-700 ring-amber-200',
  upcoming: 'bg-sky-50 text-sky-700 ring-sky-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
}

export const METHODS = ['UPI', 'Cash', 'Bank', 'Cheque']
