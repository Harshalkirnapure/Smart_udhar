import { useState } from 'react'
import { api, errText } from '../api.js'
import { addDaysISO, METHODS, todayISO } from '../lib/format.js'
import { useLang } from '../lib/i18n.js'

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

function ErrorBox({ error }) {
  if (!error) return null
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
}

function Actions({ busy, onCancel, label }) {
  const { t } = useLang()
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
      >
        {t('form.cancel')}
      </button>
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {busy ? t('form.busy') : label}
      </button>
    </div>
  )
}

export function CustomerForm({ onDone, onCancel }) {
  const { t, lang } = useLang()
  const [form, setForm] = useState({ name: '', phone: '', credit_limit: '50000' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.addCustomer({
        name: form.name,
        phone: form.phone,
        credit_limit: Number(form.credit_limit) || 0,
      })
      await onDone(t('toast.partyAdded', { name: form.name }))
    } catch (err) {
      setError(errText(err, lang))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={t('form.partyName')}>
        <input className={inputCls} value={form.name} onChange={set('name')} placeholder={t('form.partyNamePh')} autoFocus />
      </Field>
      <Field label={t('form.whatsapp')}>
        <input className={inputCls} value={form.phone} onChange={set('phone')} placeholder="9876543210" inputMode="numeric" />
      </Field>
      <Field label={t('form.creditLimit')} hint={t('form.creditLimitHint')}>
        <input className={inputCls} value={form.credit_limit} onChange={set('credit_limit')} inputMode="numeric" />
      </Field>
      <ErrorBox error={error} />
      <Actions busy={busy} onCancel={onCancel} label={t('form.addParty')} />
    </form>
  )
}

export function BillForm({ customerId, bill, onDone, onCancel }) {
  const { t, lang } = useLang()
  const editing = Boolean(bill)
  const [form, setForm] = useState({
    bill_no: bill ? bill.bill_no : '',
    amount: bill ? String(bill.amount) : '',
    bill_date: bill ? bill.bill_date : todayISO(),
    due_date: bill ? bill.due_date : addDaysISO(todayISO(), 15),
    note: bill && bill.note ? bill.note : '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const body = {
      bill_no: form.bill_no,
      amount: Number(form.amount),
      bill_date: form.bill_date,
      due_date: form.due_date,
      note: form.note,
    }
    try {
      if (editing) {
        await api.updateBill(bill.id, body)
        await onDone(t('toast.billUpdated', { no: form.bill_no }))
      } else {
        await api.addBill(customerId, body)
        await onDone(t('toast.billAdded', { no: form.bill_no }))
      }
    } catch (err) {
      setError(errText(err, lang))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {editing && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('form.editBillHint')}</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('form.billNo')}>
          <input className={inputCls} value={form.bill_no} onChange={set('bill_no')} placeholder={t('form.billNoPh')} autoFocus />
        </Field>
        <Field label={t('form.amount')}>
          <input className={inputCls} value={form.amount} onChange={set('amount')} placeholder="25000" inputMode="decimal" />
        </Field>
        <Field label={t('form.billDate')}>
          <input type="date" className={inputCls} value={form.bill_date} onChange={set('bill_date')} />
        </Field>
        <Field label={t('form.dueDate')}>
          <input type="date" className={inputCls} value={form.due_date} onChange={set('due_date')} />
        </Field>
      </div>
      <Field label={t('form.noteOptionalBill')}>
        <input className={inputCls} value={form.note} onChange={set('note')} placeholder={t('form.notePhBill')} />
      </Field>
      <ErrorBox error={error} />
      <Actions busy={busy} onCancel={onCancel} label={editing ? t('form.saveBillChanges') : t('form.addBill')} />
    </form>
  )
}

export function PaymentForm({ customerId, bill, payment, onDone, onCancel }) {
  const { t, lang } = useLang()
  const editing = Boolean(payment)
  const [form, setForm] = useState(
    editing
      ? {
          amount: String(payment.amount),
          method: payment.method || 'UPI',
          paid_at: payment.paid_at || todayISO(),
          note: payment.note || '',
        }
      : {
          amount: bill ? String(bill.balance) : '',
          method: 'UPI',
          paid_at: todayISO(),
          note: '',
        },
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (editing) {
        await api.updatePayment(payment.id, {
          amount: Number(form.amount),
          method: form.method,
          paid_at: form.paid_at,
          note: form.note,
        })
        await onDone(t('toast.paymentUpdated'))
      } else {
        await api.addPayment(customerId, {
          amount: Number(form.amount),
          method: form.method,
          paid_at: form.paid_at,
          note: form.note,
          bill_id: bill ? bill.id : undefined,
        })
        await onDone(t('toast.paymentSaved'))
      }
    } catch (err) {
      setError(errText(err, lang))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {editing && payment.bill_no ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {t('form.editPaymentHint', { no: payment.bill_no })}
        </p>
      ) : (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {bill
            ? t('form.againstBill', { no: bill.bill_no, amount: '₹' + bill.balance.toLocaleString('en-IN') })
            : t('form.oldestFirst')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('form.amountReceived')}>
          <input className={inputCls} value={form.amount} onChange={set('amount')} inputMode="decimal" autoFocus />
        </Field>
        <Field label={t('form.method')}>
          <select className={inputCls} value={form.method} onChange={set('method')}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t(`method.${m}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t('form.paymentDate')}>
        <input type="date" className={inputCls} value={form.paid_at} onChange={set('paid_at')} />
      </Field>
      <Field label={t('form.noteOptional')}>
        <input className={inputCls} value={form.note} onChange={set('note')} placeholder={t('form.notePhPayment')} />
      </Field>
      <ErrorBox error={error} />
      <Actions busy={busy} onCancel={onCancel} label={editing ? t('form.savePaymentChanges') : t('form.savePayment')} />
    </form>
  )
}
