import { useState } from 'react'
import { api, errText } from '../api.js'
import { useLang } from '../lib/i18n.js'

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

export default function Settings({ overview, onSaved }) {
  const { t, lang } = useLang()
  const s = overview.settings || {}
  const [form, setForm] = useState({
    business_name: s.business_name || '',
    upi_id: s.upi_id || '',
    phone: s.phone || '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.saveSettings(form)
      await onSaved(t('toast.settingsSaved'))
    } catch (err) {
      setError(errText(err, lang))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-xl font-bold text-slate-900">{t('set.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">{t('set.subtitle')}</p>

      <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.businessName')}</span>
          <input className={inputCls} value={form.business_name} onChange={set('business_name')} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.upiId')}</span>
          <input
            className={inputCls}
            value={form.upi_id}
            onChange={set('upi_id')}
            placeholder="yourbusiness@upi"
          />
          <span className="mt-1 block text-sm text-slate-500">{t('set.upiHint')}</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.phone')}</span>
          <input className={inputCls} value={form.phone} onChange={set('phone')} inputMode="numeric" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? t('form.busy') : t('set.save')}
        </button>
      </form>
    </div>
  )
}
