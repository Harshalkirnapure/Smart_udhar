import { useEffect, useState } from 'react'
import { api, errText, getUser, setToken } from '../api.js'
import { useLang } from '../lib/i18n.js'
import Modal from './Modal.jsx'

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

function PasswordSection() {
  const { t, lang } = useLang()
  const me = getUser()
  const [form, setForm] = useState({ current_password: '', password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    setDone('')
    if (form.password !== form.confirm) {
      setError(t('err.passwordMismatch'))
      return
    }
    setBusy(true)
    try {
      const res = await api.changePassword(me.sub, {
        current_password: form.current_password,
        password: form.password,
      })
      if (res?.token) setToken(res.token)
      setForm({ current_password: '', password: '', confirm: '' })
      setDone(t('toast.passwordChanged'))
    } catch (err) {
      setError(errText(err, lang))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-base font-bold text-slate-900">{t('set.account')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('set.accountSub')}</p>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.currentPassword')}</span>
        <input
          type="password"
          className={inputCls}
          value={form.current_password}
          onChange={set('current_password')}
          autoComplete="current-password"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.newPassword')}</span>
        <input
          type="password"
          className={inputCls}
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-600">{t('set.confirmPassword')}</span>
        <input
          type="password"
          className={inputCls}
          value={form.confirm}
          onChange={set('confirm')}
          autoComplete="new-password"
        />
      </label>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {done && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{done}</p>}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {busy ? t('form.busy') : t('set.changePassword')}
      </button>
    </form>
  )
}

function StaffSection() {
  const { t, lang } = useLang()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ name: '', username: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [resetUser, setResetUser] = useState(null)
  const [resetPw, setResetPw] = useState('')
  const [resetError, setResetError] = useState('')
  const [delUser, setDelUser] = useState(null)
  const [dlgBusy, setDlgBusy] = useState(false)
  const [dlgError, setDlgError] = useState('')

  async function load() {
    try {
      const res = await api.listUsers()
      setUsers(res.users || [])
    } catch (err) {
      setError(errText(err, lang))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function set(key) {
    return (e) => setForm({ ...form, [key]: e.target.value })
  }

  async function addStaff(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNote('')
    try {
      await api.addUser(form)
      setNote(t('toast.staffAdded', { name: form.username.trim().toLowerCase() }))
      setForm({ name: '', username: '', password: '' })
      await load()
    } catch (err) {
      setError(errText(err, lang))
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword(e) {
    e.preventDefault()
    setDlgBusy(true)
    setResetError('')
    try {
      await api.changePassword(resetUser.username, { password: resetPw })
      setNote(t('toast.staffPasswordReset', { name: resetUser.name }))
      setResetUser(null)
      setResetPw('')
    } catch (err) {
      setResetError(errText(err, lang))
    } finally {
      setDlgBusy(false)
    }
  }

  async function deleteLogin() {
    setDlgBusy(true)
    setDlgError('')
    try {
      await api.deleteUser(delUser.username)
      setNote(t('toast.staffDeleted', { name: delUser.name }))
      setDelUser(null)
      await load()
    } catch (err) {
      setDlgError(errText(err, lang))
    } finally {
      setDlgBusy(false)
    }
  }

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold text-slate-900">{t('set.staff')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('set.staffSub')}</p>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">{t('app.loading')}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {users.map((u) => (
            <li key={u.username} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-900">
                  {u.name}{' '}
                  <span className="text-xs font-normal text-slate-500">({u.username})</span>
                </div>
                <div className="text-xs text-slate-500">
                  {u.role === 'owner' ? t('set.roleOwner') : t('set.roleStaff')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetUser(u)
                  setResetPw('')
                  setResetError('')
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('set.resetPassword')}
              </button>
              {u.role !== 'owner' && (
                <button
                  type="button"
                  onClick={() => {
                    setDelUser(u)
                    setDlgError('')
                  }}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  {t('set.deleteLogin')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {users.length <= 1 && !loading && <p className="mt-2 text-sm text-slate-500">{t('set.noStaff')}</p>}

      <form onSubmit={addStaff} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">{t('set.staffName')}</span>
            <input className={inputCls} value={form.name} onChange={set('name')} placeholder={t('set.staffNamePh')} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">{t('set.staffUsername')}</span>
            <input
              className={inputCls}
              value={form.username}
              onChange={set('username')}
              placeholder={t('set.staffUsernamePh')}
              autoCapitalize="none"
            />
          </label>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">{t('set.staffPassword')}</span>
          <input
            type="password"
            className={inputCls}
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {note && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? t('form.busy') : t('set.addStaff')}
        </button>
      </form>

      {resetUser && (
        <Modal title={t('set.resetFor', { name: resetUser.name })} onClose={() => setResetUser(null)}>
          <form onSubmit={resetPassword} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">{t('set.newPassword')}</span>
              <input
                type="password"
                className={inputCls}
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                autoComplete="new-password"
                autoFocus
              />
            </label>
            {resetError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{resetError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                {t('form.cancel')}
              </button>
              <button
                type="submit"
                disabled={dlgBusy}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {dlgBusy ? t('form.busy') : t('set.resetPassword')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {delUser && (
        <Modal title={t('set.deleteLoginTitle')} onClose={() => setDelUser(null)}>
          <p className="text-sm text-slate-700">{t('set.deleteLoginBody', { name: delUser.name })}</p>
          {dlgError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{dlgError}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDelUser(null)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              {t('confirm.cancel')}
            </button>
            <button
              type="button"
              onClick={deleteLogin}
              disabled={dlgBusy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {dlgBusy ? t('confirm.deleting') : t('set.deleteLoginYes')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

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
  const isOwner = getUser()?.role === 'owner'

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

      <PasswordSection />
      {isOwner && <StaffSection />}
    </div>
  )
}
