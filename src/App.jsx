import { useCallback, useEffect, useState } from 'react'
import { api, errText, getToken, getUser, setToken } from './api.js'
import { LANGUAGES, useLang } from './lib/i18n.js'
import Dashboard from './components/Dashboard.jsx'
import Customers from './components/Customers.jsx'
import CustomerDetail from './components/CustomerDetail.jsx'
import Settings from './components/Settings.jsx'
import Modal from './components/Modal.jsx'
import { CustomerForm, BillForm, PaymentForm } from './components/Forms.jsx'
import { billReminderMessage, statementFileName, statementMessage, waLink } from './lib/messages.js'

const TABS = [
  { key: 'dashboard', labelKey: 'nav.home' },
  { key: 'customers', labelKey: 'nav.parties' },
  { key: 'settings', labelKey: 'nav.settings' },
]

function LangSwitch() {
  const { lang, setLang, t } = useLang()
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="text-xs font-medium text-slate-500">{t('lang.label')}</span>
      <select
        aria-label={t('lang.label')}
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function LoginScreen({ onLogin }) {
  const { t, lang } = useLang()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.login(username, password)
      onLogin(res.token)
    } catch (err) {
      setError(errText(err, lang) || t('login.failed'))
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-3 flex justify-end">
          <LangSwitch />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">₹</div>
          <div>
            <div className="text-lg font-bold text-slate-900">Smart Udhar</div>
            <div className="text-xs text-slate-500">{t('brandSub')}</div>
          </div>
        </div>
        <h1 className="mt-5 text-base font-semibold text-slate-900">{t('login.title')}</h1>
        <label className="mt-4 block">
          <span className="mb-1 block text-xs font-medium text-slate-600">{t('login.username')}</span>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="mt-3 block">
          <span className="mb-1 block text-xs font-medium text-slate-600">{t('login.password')}</span>
          <input
            type="password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoFocus
          />
        </label>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? t('login.busy') : t('login.submit')}
        </button>
      </form>
    </div>
  )
}

export default function App() {
  const { t, lang } = useLang()
  const [authed, setAuthed] = useState(() => Boolean(getToken()))
  const [overview, setOverview] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('dashboard')
  const [selectedCustomerId, setSelectedCustomerId] = useState(null)
  const [version, setVersion] = useState(0)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    document.documentElement.lang = lang
    document.title =
      lang === 'hi' ? 'Smart Udhar – उधार खाता' : 'Smart Udhar – Credit & Collections'
  }, [lang])

  const refresh = useCallback(async () => {
    try {
      const data = await api.overview()
      setOverview(data)
      setError('')
    } catch (e) {
      if (e.status === 401) {
        setToken('')
        setAuthed(false)
        setOverview(null)
      } else {
        setError(errText(e, lang) || t('app.dataError'))
      }
    }
  }, [lang, t])

  function handleLogin(token) {
    setToken(token)
    setAuthed(true)
    setError('')
    refresh()
  }

  function logout() {
    setToken('')
    setAuthed(false)
    setOverview(null)
  }

  useEffect(() => {
    if (authed) refresh()
  }, [refresh, authed])

  function notify(message) {
    setToast(message)
    setTimeout(() => setToast(''), 3500)
  }

  async function afterChange(message) {
    setModal(null)
    setVersion((v) => v + 1)
    await refresh()
    if (message) notify(message)
  }

  function openCustomer(id) {
    setSelectedCustomerId(id)
    setTab('customers')
  }

  function goTab(key) {
    setSelectedCustomerId(null)
    setTab(key)
  }

  function sendBillReminder(customer, bill) {
    if (!overview.settings) {
      setTab('settings')
      notify(t('toast.needUpi'))
      return
    }
    const text = billReminderMessage(overview.settings, customer, bill, overview.today, lang)
    window.open(waLink(customer.phone, text), '_blank', 'noopener')
    api
      .remindBill(bill.id)
      .then(() => {
        setVersion((v) => v + 1)
        refresh()
        notify(t('toast.reminderOpened', { name: customer.name }))
      })
      .catch((e) => notify(errText(e, lang)))
  }

  function sendStatement(customer) {
    if (!overview.settings) {
      setTab('settings')
      notify(t('toast.needUpi'))
      return
    }
    if (!customer.openBills || customer.openBills.length === 0) {
      notify(t('toast.noOpenBills'))
      return
    }
    const text = statementMessage(overview.settings, customer, customer.openBills, overview.today, lang)
    window.open(waLink(customer.phone, text), '_blank', 'noopener')
    api
      .remindCustomer(customer.id)
      .then(() => {
        setVersion((v) => v + 1)
        refresh()
        notify(t('toast.statementOpened', { name: customer.name }))
      })
      .catch((e) => notify(errText(e, lang)))
  }

  async function shareStatementPdf(customer) {
    if (!overview.settings) {
      setTab('settings')
      notify(t('toast.needUpi'))
      return
    }
    if (!customer.openBills || customer.openBills.length === 0) {
      notify(t('toast.noOpenBills'))
      return
    }
    const filename = statementFileName(customer.name, overview.today)
    const text = statementMessage(overview.settings, customer, customer.openBills, overview.today, lang)
    try {
      const blob = await api.statementPdfBlob(customer.id)
      const file = new File([blob], filename, { type: 'application/pdf' })

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Statement - ${customer.name}`,
            text,
          })
          await api.remindCustomer(customer.id)
          setVersion((v) => v + 1)
          refresh()
          notify(t('toast.pdfShared', { name: customer.name }))
          return
        } catch (e) {
          if (e && e.name === 'AbortError') return
        }
      }

      // Fallback: save the PDF, then open the WhatsApp chat with the text statement.
      const blobUrl = URL.createObjectURL(blob)
      const downloadLink = document.createElement('a')
      downloadLink.href = blobUrl
      downloadLink.download = filename
      document.body.appendChild(downloadLink)
      downloadLink.click()
      downloadLink.remove()
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)

      const wa = document.createElement('a')
      wa.href = waLink(customer.phone, text)
      wa.target = '_blank'
      wa.rel = 'noopener'
      document.body.appendChild(wa)
      wa.click()
      wa.remove()

      await api.remindCustomer(customer.id)
      setVersion((v) => v + 1)
      refresh()
      notify(t('toast.pdfDownloaded'))
    } catch (e) {
      notify(errText(e, lang) || t('toast.pdfFailed'))
    }
  }

  if (!authed) return <LoginScreen onLogin={handleLogin} />

  if (error && !overview) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="text-lg font-semibold text-red-700">{t('app.loadFailedTitle')}</p>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <p className="mt-4 text-sm text-slate-500">
          {t('app.loadFailedHint')}{' '}
          <button onClick={logout} className="font-medium text-indigo-600">
            {t('nav.logout')}
          </button>
        </p>
      </div>
    )
  }

  if (!overview) {
    return <div className="p-10 text-center text-slate-500">{t('app.loading')}</div>
  }

  const user = getUser()
  const userName = user ? (user.role === 'owner' ? t('set.roleOwner') : user.name || user.sub) : ''

  const selectedSummary = selectedCustomerId
    ? overview.customers.find((c) => c.id === selectedCustomerId)
    : null

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
              ₹
            </div>
            <div>
              <div className="text-base font-bold leading-tight text-slate-900">Smart Udhar</div>
              <div className="text-xs text-slate-500">{overview.settings?.business_name || t('brandSub')}</div>
            </div>
          </div>
          <nav className="flex flex-wrap items-center gap-1 sm:ml-auto">
            {TABS.map((item) => (
              <button
                key={item.key}
                onClick={() => goTab(item.key)}
                className={
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition ' +
                  (tab === item.key
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')
                }
              >
                {t(item.labelKey)}
              </button>
            ))}
            {userName && (
              <span className="ml-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                {t('nav.loggedIn', { name: userName })}
              </span>
            )}
            <button
              onClick={logout}
              className="ml-1 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              {t('nav.logout')}
            </button>
            <span className="ml-1 border-l border-slate-200 pl-2">
              <LangSwitch />
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {tab === 'dashboard' && (
          <Dashboard
            overview={overview}
            onOpenCustomer={openCustomer}
            onSendStatement={sendStatement}
            onRecordPayment={(customer) =>
              setModal({ type: 'payment', customerId: customer.id, customerName: customer.name })
            }
            onAddCustomer={() => setModal({ type: 'customer' })}
          />
        )}

        {tab === 'customers' && !selectedCustomerId && (
          <Customers
            overview={overview}
            onOpenCustomer={setSelectedCustomerId}
            onAddCustomer={() => setModal({ type: 'customer' })}
          />
        )}

        {tab === 'customers' && selectedCustomerId && (
          <CustomerDetail
            id={selectedCustomerId}
            version={version}
            onBack={() => setSelectedCustomerId(null)}
            onAddBill={(customer) =>
              setModal({ type: 'bill', customerId: customer.id, customerName: customer.name })
            }
            onRecordPayment={(customer, bill) =>
              setModal({
                type: 'payment',
                customerId: customer.id,
                customerName: customer.name,
                bill,
              })
            }
            onSendBillReminder={sendBillReminder}
            onShareStatementPdf={shareStatementPdf}
            onChanged={afterChange}
            summary={selectedSummary}
          />
        )}

        {tab === 'settings' && <Settings overview={overview} onSaved={afterChange} />}
      </main>

      {modal?.type === 'customer' && (
        <Modal title={t('modal.addParty')} onClose={() => setModal(null)}>
          <CustomerForm onDone={afterChange} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === 'bill' && (
        <Modal title={t('modal.newBill', { name: modal.customerName })} onClose={() => setModal(null)}>
          <BillForm customerId={modal.customerId} onDone={afterChange} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === 'payment' && (
        <Modal title={t('modal.payment', { name: modal.customerName })} onClose={() => setModal(null)}>
          <PaymentForm
            customerId={modal.customerId}
            bill={modal.bill || null}
            onDone={afterChange}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}
