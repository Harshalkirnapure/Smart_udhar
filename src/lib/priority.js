import { inr } from './format.js'

// Rule-based collection priority. Higher score = follow up first.
// Factors: overdue days, share of outstanding that is overdue, credit limit use, overdue size.
export function priorityScore(c) {
  const overdueRatio = c.outstanding > 0 ? c.overdue / c.outstanding : 0
  const limitUse = c.credit_limit > 0 ? Math.min(c.outstanding / c.credit_limit, 1.5) : 0
  const days = Math.min(c.maxOverdueDays || 0, 90)
  return Math.round(days * 1.2 + overdueRatio * 40 + limitUse * 30 + Math.min(c.overdue / 1000, 30))
}

export function priorityReason(c, t) {
  if (c.overdue <= 0) {
    if (c.credit_limit > 0 && c.outstanding >= c.credit_limit) {
      return t('prio.limitFull', { used: inr(c.outstanding), limit: inr(c.credit_limit) })
    }
    return c.outstanding > 0 ? t('prio.notDue') : t('prio.noDues')
  }
  const parts = [t('prio.late', { days: c.maxOverdueDays })]
  if (c.outstanding > c.overdue) {
    parts.push(t('prio.totalLeft', { amount: inr(c.outstanding) }))
  }
  return parts.join(' · ')
}

export function priorityLabel(score, t) {
  if (score >= 80) return { text: t('prio.callToday'), cls: 'bg-red-100 text-red-700' }
  if (score >= 50) return { text: t('prio.high'), cls: 'bg-orange-100 text-orange-700' }
  if (score >= 25) return { text: t('prio.medium'), cls: 'bg-amber-100 text-amber-700' }
  return { text: t('prio.low'), cls: 'bg-slate-100 text-slate-600' }
}
