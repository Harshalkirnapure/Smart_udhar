import { useState } from 'react'
import { inr } from '../lib/format.js'
import { useLang } from '../lib/i18n.js'

export default function Customers({ overview, onOpenCustomer, onAddCustomer }) {
  const { t } = useLang()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const list = overview.customers.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q),
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('cust.title')}</h1>
          <p className="text-sm text-slate-500">{t('cust.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('cust.search')}
            className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:w-64"
          />
          <button
            onClick={onAddCustomer}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {t('cust.add')}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('table.party')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.outstanding')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.overdue')}</th>
                <th className="px-4 py-2.5 font-medium">{t('cust.limit')}</th>
                <th className="px-4 py-2.5 text-right font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((c) => {
                const use = c.credit_limit > 0 ? Math.round((c.outstanding / c.credit_limit) * 100) : null
                const over = c.credit_limit > 0 && c.outstanding > c.credit_limit
                return (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenCustomer(c.id)}
                        className="text-left font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {c.name}
                      </button>
                      <div className="text-xs text-slate-500">{c.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900">{inr(c.outstanding)}</td>
                    <td className={'px-4 py-3 text-right font-medium ' + (c.overdue > 0 ? 'text-red-600' : 'text-slate-400')}>
                      {c.overdue > 0 ? inr(c.overdue) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {use === null ? (
                        <span className="text-xs text-slate-400">{t('cust.noLimit')}</span>
                      ) : (
                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>
                              {inr(c.outstanding)} / {inr(c.credit_limit)}
                            </span>
                            <span className={over ? 'font-semibold text-red-600' : ''}>{use}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={'h-full rounded-full ' + (over ? 'bg-red-500' : 'bg-indigo-500')}
                              style={{ width: `${Math.min(100, use)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => onOpenCustomer(c.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {t('cust.open')}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {list.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    {overview.customers.length === 0 ? t('cust.empty') : t('cust.noMatch')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {list.map((c) => {
            const use = c.credit_limit > 0 ? Math.round((c.outstanding / c.credit_limit) * 100) : null
            const over = c.credit_limit > 0 && c.outstanding > c.credit_limit
            return (
              <button
                key={c.id}
                onClick={() => onOpenCustomer(c.id)}
                className="block w-full p-4 text-left hover:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.phone}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-semibold text-slate-900">{inr(c.outstanding)}</div>
                    {c.overdue > 0 ? (
                      <div className="text-xs font-medium text-red-600">{t('cust.late', { amount: inr(c.overdue) })}</div>
                    ) : (
                      <div className="text-xs text-slate-400">{t('cust.onTime')}</div>
                    )}
                  </div>
                </div>
                {use !== null && (
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        {t('cust.limit')} {inr(c.outstanding)} / {inr(c.credit_limit)}
                      </span>
                      <span className={over ? 'font-semibold text-red-600' : ''}>{use}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={'h-full rounded-full ' + (over ? 'bg-red-500' : 'bg-indigo-500')}
                        style={{ width: `${Math.min(100, use)}%` }}
                      />
                    </div>
                  </div>
                )}
              </button>
            )
          })}
          {list.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              {overview.customers.length === 0 ? t('cust.empty') : t('cust.noMatch')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
