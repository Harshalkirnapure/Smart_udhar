import { priorityLabel, priorityReason, priorityScore } from '../lib/priority.js'
import { fmtDate, fmtDateTime, inr } from '../lib/format.js'
import { useLang } from '../lib/i18n.js'

function StatCard({ label, value, sub, tone = 'slate' }) {
  const tones = {
    slate: 'text-slate-900',
    red: 'text-red-600',
    amber: 'text-amber-600',
    emerald: 'text-emerald-600',
    indigo: 'text-indigo-600',
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={'mt-1.5 text-2xl font-bold ' + tones[tone]}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

export default function Dashboard({ overview, onOpenCustomer, onSendStatement, onRecordPayment, onAddCustomer }) {
  const { t, lang } = useLang()
  const { totals, ageing, customers, recentPayments, recentReminders, today } = overview
  const maxAgeing = Math.max(1, ...ageing.map((a) => a.amount))
  const prioritized = customers
    .map((c) => ({ ...c, score: priorityScore(c), reason: priorityReason(c, t) }))
    .sort((a, b) => b.score - a.score || b.overdue - a.overdue)
  const maxScore = Math.max(1, ...prioritized.map((c) => c.score))
  const topPriority = prioritized.filter((c) => c.overdue > 0)
  const others = prioritized.filter((c) => c.overdue <= 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('dash.title')}</h1>
          <p className="text-sm text-slate-500">
            {t('dash.subtitle', {
              date: fmtDate(today, lang),
              parties: totals.customers,
              late: totals.overdueCustomers,
            })}
          </p>
        </div>
        <button
          onClick={onAddCustomer}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          {t('dash.addParty')}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t('dash.totalOutstanding')} value={inr(totals.outstanding)} sub={t('dash.totalOutstandingSub')} />
        <StatCard
          label={t('dash.overdue')}
          value={inr(totals.overdue)}
          sub={t('dash.overdueSub', { n: totals.overdueCustomers })}
          tone="red"
        />
        <StatCard
          label={t('dash.dueSoon')}
          value={inr(totals.dueSoon)}
          sub={t('dash.dueSoonSub', { n: totals.dueSoonCount })}
          tone="amber"
        />
        <StatCard
          label={t('dash.collected')}
          value={inr(totals.collectedThisMonth)}
          sub={t('dash.collectedSub')}
          tone="emerald"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{t('dash.followTitle')}</h2>
                <p className="text-xs text-slate-500">{t('dash.followSub')}</p>
              </div>
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t('table.party')}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t('table.outstanding')}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t('table.overdue')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('table.priority')}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t('table.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...topPriority, ...others].map((c) => {
                    const label = priorityLabel(c.score, t)
                    const overLimit = c.credit_limit > 0 && c.outstanding > c.credit_limit
                    return (
                      <tr key={c.id} className="align-top hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <button
                            onClick={() => onOpenCustomer(c.id)}
                            className="text-left font-semibold text-slate-900 hover:text-indigo-700"
                          >
                            {c.name}
                          </button>
                          <div className="text-xs text-slate-500">{c.phone}</div>
                          <div className="mt-0.5 text-xs text-slate-500">{c.reason}</div>
                          {overLimit && (
                            <div className="mt-1 inline-block rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                              {t('dash.overLimit')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {inr(c.outstanding)}
                          <div className="text-xs font-normal text-slate-500">
                            {t('dash.openBills', { n: c.openBills.length })}
                          </div>
                        </td>
                        <td className={'px-4 py-3 text-right font-medium ' + (c.overdue > 0 ? 'text-red-600' : 'text-slate-400')}>
                          {c.overdue > 0 ? inr(c.overdue) : '—'}
                          {c.overdue > 0 && (
                            <div className="text-xs font-normal text-slate-500">
                              {t('dash.daysLate', { n: c.maxOverdueDays })}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={'inline-block rounded-md px-2 py-0.5 text-xs font-semibold ' + label.cls}>
                            {label.text}
                          </span>
                          <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${Math.min(100, Math.round((c.score / maxScore) * 100))}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => onSendStatement(c)}
                              disabled={c.outstanding <= 0}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                              title={t('dash.whatsappTitle')}
                            >
                              {t('btn.whatsapp')}
                            </button>
                            <button
                              onClick={() => onRecordPayment(c)}
                              disabled={c.outstanding <= 0}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              {t('btn.paymentReceived')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {prioritized.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                        {t('dash.empty')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {[...topPriority, ...others].map((c) => {
                const label = priorityLabel(c.score, t)
                const overLimit = c.credit_limit > 0 && c.outstanding > c.credit_limit
                return (
                  <div key={c.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          onClick={() => onOpenCustomer(c.id)}
                          className="text-left font-semibold text-slate-900"
                        >
                          {c.name}
                        </button>
                        <div className="text-xs text-slate-500">{c.phone}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-semibold text-slate-900">{inr(c.outstanding)}</div>
                        {c.overdue > 0 ? (
                          <div className="text-xs font-medium text-red-600">
                            {t('dash.overdueMobile', { amount: inr(c.overdue), days: c.maxOverdueDays })}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400">{t('dash.openBills', { n: c.openBills.length })}</div>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{c.reason}</p>
                    {overLimit && (
                      <div className="mt-1 inline-block rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                        {t('dash.overLimit')}
                      </div>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className={'inline-block rounded-md px-2 py-0.5 text-xs font-semibold ' + label.cls}>
                        {label.text}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => onSendStatement(c)}
                          disabled={c.outstanding <= 0}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          {t('btn.whatsapp')}
                        </button>
                        <button
                          onClick={() => onRecordPayment(c)}
                          disabled={c.outstanding <= 0}
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                        >
                          {t('btn.paymentReceived')}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
              {prioritized.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-slate-500">{t('dash.empty')}</div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">{t('dash.ageingTitle')}</h2>
            <p className="text-xs text-slate-500">{t('dash.ageingSub')}</p>
            <div className="mt-4 space-y-3">
              {ageing.map((a, i) => (
                <div key={a.key || a.label} className="flex items-center gap-3">
                  <div className="w-28 shrink-0 text-xs text-slate-600">
                    {a.key ? t(`ageing.${a.key}`) : a.label}
                  </div>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={
                        'h-full rounded-full ' +
                        (i === 0 ? 'bg-sky-400' : i === 1 ? 'bg-amber-400' : i === 2 ? 'bg-orange-500' : 'bg-red-500')
                      }
                      style={{ width: `${Math.round((a.amount / maxAgeing) * 100)}%` }}
                    />
                  </div>
                  <div className="w-24 shrink-0 text-right text-xs font-medium text-slate-800">{inr(a.amount)}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">{t('dash.recentPayments')}</h2>
            <ul className="mt-3 space-y-2.5">
              {recentPayments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-2 text-sm">
                  <div>
                    <div className="font-medium text-slate-800">{p.customer_name}</div>
                    <div className="text-xs text-slate-500">
                      {fmtDate(p.paid_at, lang)} · {t(`method.${p.method}`)}
                      {p.bill_no ? ` · ${p.bill_no}` : ''}
                    </div>
                  </div>
                  <div className="font-semibold text-emerald-600">+{inr(p.amount)}</div>
                </li>
              ))}
              {recentPayments.length === 0 && <li className="text-sm text-slate-500">{t('dash.noPayments')}</li>}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">{t('dash.reminderLog')}</h2>
            <ul className="mt-3 space-y-2.5">
              {recentReminders.map((r) => (
                <li key={r.id} className="text-sm">
                  <div className="font-medium text-slate-800">{r.customer_name}</div>
                  <div className="text-xs text-slate-500">
                    {r.kind === 'statement' ? t('dash.reminderStatement') : t('dash.reminderBill')} ·{' '}
                    {fmtDateTime(r.sent_at, lang)}
                  </div>
                </li>
              ))}
              {recentReminders.length === 0 && (
                <li className="text-sm text-slate-500">{t('dash.noReminders')}</li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
