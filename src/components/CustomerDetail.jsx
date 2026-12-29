import { useCallback, useEffect, useState } from 'react'
import { api, errText } from '../api.js'
import { billStatus, fmtDate, fmtDateTime, inr, statusClass } from '../lib/format.js'
import { useLang } from '../lib/i18n.js'
import Modal from './Modal.jsx'
import { BillForm, PaymentForm } from './Forms.jsx'

export default function CustomerDetail({
  id,
  version,
  onBack,
  onAddBill,
  onRecordPayment,
  onSendBillReminder,
  onShareStatementPdf,
  onChanged,
  summary,
}) {
  const { t, lang } = useLang()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  function openDialog(next) {
    setDeleteError('')
    setDeleteBusy(false)
    setDialog(next)
  }

  function closeDialog() {
    if (deleteBusy) return
    setDialog(null)
    setDeleteError('')
  }

  async function confirmDelete() {
    if (!dialog) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      if (dialog.type === 'deleteBill') {
        const no = dialog.bill.bill_no
        await api.deleteBill(dialog.bill.id)
        setDialog(null)
        setDeleteBusy(false)
        await onChanged(t('toast.billDeleted', { no }))
      } else {
        await api.deletePayment(dialog.payment.id)
        setDialog(null)
        setDeleteBusy(false)
        await onChanged(t('toast.paymentDeleted'))
      }
    } catch (e) {
      setDeleteError(errText(e, lang))
      setDeleteBusy(false)
    }
  }

  async function afterEdit(message) {
    setDialog(null)
    await onChanged(message)
  }

  async function downloadPdf() {
    setPdfBusy(true)
    try {
      const blob = await api.statementPdfBlob(customer.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Statement-${customer.name.replace(/[^a-z0-9]+/gi, '-')}-${today}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      setError(errText(e, lang))
    } finally {
      setPdfBusy(false)
    }
  }

  const load = useCallback(async () => {
    try {
      setData(await api.customer(id))
      setError('')
    } catch (e) {
      setError(errText(e, lang))
    }
  }, [id, lang])

  useEffect(() => {
    load()
  }, [load, version])

  if (error) return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>
  if (!data) return <div className="p-8 text-center text-slate-500">{t('app.loading')}</div>

  const { customer, bills, payments, reminders, outstanding, overdue, today } = data
  const available = Math.max(0, customer.credit_limit - outstanding)
  const overLimit = customer.credit_limit > 0 && outstanding > customer.credit_limit
  const statementTarget = summary || { ...customer, outstanding, openBills: bills.filter((b) => b.balance > 0.005) }
  const openBills = bills.filter((b) => b.balance > 0.005)

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="text-sm font-medium text-slate-600 hover:text-indigo-700">
        {t('detail.back')}
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{customer.name}</h1>
          <p className="text-sm text-slate-500">
            {t('detail.since', { phone: customer.phone, date: fmtDate(customer.created_at, lang) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onAddBill(customer)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('detail.addBill')}
          </button>
          <button
            onClick={downloadPdf}
            disabled={openBills.length === 0 || pdfBusy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {pdfBusy ? t('detail.preparing') : t('detail.downloadPdf')}
          </button>
          <button
            onClick={() => onShareStatementPdf(statementTarget)}
            disabled={openBills.length === 0}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {t('detail.pdfWhatsapp')}
          </button>
          <button
            onClick={() => onRecordPayment(customer, null)}
            disabled={outstanding <= 0}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            {t('detail.recordPayment')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{t('detail.outstanding')}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{inr(outstanding)}</div>
          <div className="text-xs text-slate-500">{t('dash.openBills', { n: openBills.length })}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{t('detail.overdue')}</div>
          <div className={'mt-1 text-2xl font-bold ' + (overdue > 0 ? 'text-red-600' : 'text-slate-900')}>
            {inr(overdue)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{t('detail.creditLimit')}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{inr(customer.credit_limit)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{t('detail.creditAvailable')}</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{inr(available)}</div>
        </div>
      </div>

      {overLimit && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {t('detail.overLimit', { amount: inr(outstanding - customer.credit_limit) })}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">{t('detail.bills')}</h2>
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('table.bill')}</th>
                <th className="px-4 py-2.5 font-medium">{t('table.billDate')}</th>
                <th className="px-4 py-2.5 font-medium">{t('table.dueDate')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.amount')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.paid')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.balance')}</th>
                <th className="px-4 py-2.5 font-medium">{t('table.status')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('table.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.map((bill) => {
                const status = billStatus(bill, today)
                return (
                  <tr key={bill.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{bill.bill_no}</div>
                      {bill.note && <div className="text-xs text-slate-500">{bill.note}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{fmtDate(bill.bill_date, lang)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtDate(bill.due_date, lang)}</td>
                    <td className="px-4 py-3 text-right text-slate-800">{inr(bill.amount)}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{inr(bill.paid)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{inr(bill.balance)}</td>
                    <td className="px-4 py-3">
                      <span className={'inline-block rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ' + statusClass[status]}>
                        {t(`status.${status}`)}
                      </span>
                      {bill.last_reminder && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          {t('detail.reminded', { when: fmtDateTime(bill.last_reminder, lang) })}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {bill.balance > 0.005 ? (
                          <>
                            <button
                              onClick={() => onSendBillReminder(customer, bill)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                              title={t('detail.remindTitle')}
                            >
                              {t('btn.remind')}
                            </button>
                            <button
                              onClick={() => onRecordPayment(customer, bill)}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                            >
                              {t('btn.paymentReceived')}
                            </button>
                          </>
                        ) : (
                          <span className="self-center text-xs text-slate-400">{t('detail.settled')}</span>
                        )}
                        <button
                          onClick={() => openDialog({ type: 'editBill', bill })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {t('btn.edit')}
                        </button>
                        <button
                          onClick={() => openDialog({ type: 'deleteBill', bill })}
                          className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                        >
                          {t('btn.delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {bills.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    {t('detail.emptyBills')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {bills.map((bill) => {
            const status = billStatus(bill, today)
            return (
              <div key={bill.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{bill.bill_no}</div>
                    {bill.note && <div className="text-xs text-slate-500">{bill.note}</div>}
                    <div className="mt-1 text-xs text-slate-500">
                      {t('detail.billLine', {
                        billDate: fmtDate(bill.bill_date, lang),
                        dueDate: fmtDate(bill.due_date, lang),
                      })}
                    </div>
                  </div>
                  <span
                    className={'shrink-0 inline-block rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ' + statusClass[status]}
                  >
                    {t(`status.${status}`)}
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2 text-xs text-slate-500">
                  <div>{t('detail.amountLine', { amount: inr(bill.amount), paid: inr(bill.paid) })}</div>
                  <div className="shrink-0 text-right text-sm font-semibold text-slate-900">
                    {inr(bill.balance)}
                  </div>
                </div>
                {bill.last_reminder && (
                  <div className="mt-1 text-[11px] text-slate-500">
                    {t('detail.reminded', { when: fmtDateTime(bill.last_reminder, lang) })}
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
                  {bill.balance > 0.005 ? (
                    <>
                      <button
                        onClick={() => onSendBillReminder(customer, bill)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {t('btn.remind')}
                      </button>
                      <button
                        onClick={() => onRecordPayment(customer, bill)}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        {t('btn.paymentReceived')}
                      </button>
                    </>
                  ) : (
                    <span className="self-center text-xs text-slate-400">{t('detail.settled')}</span>
                  )}
                  <button
                    onClick={() => openDialog({ type: 'editBill', bill })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {t('btn.edit')}
                  </button>
                  <button
                    onClick={() => openDialog({ type: 'deleteBill', bill })}
                    className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    {t('btn.delete')}
                  </button>
                </div>
              </div>
            )
          })}
          {bills.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-500">{t('detail.emptyBills')}</div>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-base font-semibold text-slate-900">{t('detail.paymentHistory')}</h2>
          </div>
          <ul className="divide-y divide-slate-100">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5 text-sm">
                <div>
                  <span className="font-medium text-slate-800">{inr(p.amount)}</span>{' '}
                  <span className="text-slate-500">· {t(`method.${p.method}`)}</span>
                  {p.bill_no && <span className="text-slate-500"> · {p.bill_no}</span>}
                  <div className="text-xs text-slate-500">
                    {fmtDate(p.paid_at, lang)}
                    {p.note ? ` · ${p.note}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-xs font-semibold text-emerald-600">{t('detail.received')}</span>
                  <button
                    onClick={() => openDialog({ type: 'editPayment', payment: p })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {t('btn.edit')}
                  </button>
                  <button
                    onClick={() => openDialog({ type: 'deletePayment', payment: p })}
                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    {t('btn.delete')}
                  </button>
                </div>
              </li>
            ))}
            {payments.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">{t('detail.noPayments')}</li>}
          </ul>
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-base font-semibold text-slate-900">{t('detail.remindersSent')}</h2>
          </div>
          <ul className="divide-y divide-slate-100">
            {reminders.map((r) => (
              <li key={r.id} className="px-4 py-2.5 text-sm">
                <div className="font-medium text-slate-800">
                  {r.kind === 'statement' ? t('detail.reminderStatement') : t('detail.reminderBill')}
                </div>
                <div className="text-xs text-slate-500">{fmtDateTime(r.sent_at, lang)}</div>
              </li>
            ))}
            {reminders.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">{t('detail.noReminders')}</li>}
          </ul>
        </section>
      </div>

      {dialog?.type === 'editBill' && (
        <Modal title={t('modal.editBill', { no: dialog.bill.bill_no })} onClose={closeDialog}>
          <BillForm bill={dialog.bill} onDone={afterEdit} onCancel={closeDialog} />
        </Modal>
      )}

      {dialog?.type === 'editPayment' && (
        <Modal title={t('modal.editPayment', { name: customer.name })} onClose={closeDialog}>
          <PaymentForm
            customerId={customer.id}
            payment={dialog.payment}
            onDone={afterEdit}
            onCancel={closeDialog}
          />
        </Modal>
      )}

      {dialog?.type === 'deleteBill' && (
        <Modal title={t('modal.deleteBill', { no: dialog.bill.bill_no })} onClose={closeDialog}>
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {t('confirm.deleteBillBody', { no: dialog.bill.bill_no, amount: inr(dialog.bill.amount) })}
          </p>
          {deleteError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={closeDialog}
              disabled={deleteBusy}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
            >
              {t('confirm.cancel')}
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleteBusy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {deleteBusy ? t('confirm.deleting') : t('confirm.deleteBillYes')}
            </button>
          </div>
        </Modal>
      )}

      {dialog?.type === 'deletePayment' && (
        <Modal title={t('modal.deletePayment', { name: customer.name })} onClose={closeDialog}>
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {t('confirm.deletePaymentBody', { amount: inr(dialog.payment.amount) })}
          </p>
          {deleteError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={closeDialog}
              disabled={deleteBusy}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
            >
              {t('confirm.cancel')}
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleteBusy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {deleteBusy ? t('confirm.deleting') : t('confirm.deletePaymentYes')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
