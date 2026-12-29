import { createContext, createElement, useCallback, useContext, useMemo, useState } from 'react'

const STORAGE_KEY = 'smart-udhar-lang'

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
]

const en = {
  brandSub: 'Credit & Collections',
  'nav.home': 'Home',
  'nav.parties': 'Parties',
  'nav.settings': 'Settings',
  'nav.logout': 'Log out',
  'lang.label': 'Language',

  'login.title': 'Log in to your business',
  'login.username': 'Username',
  'login.password': 'Password',
  'login.busy': 'Logging in…',
  'login.submit': 'Log in',
  'login.failed': 'Could not log in',

  'app.loading': 'Loading…',
  'app.loadFailedTitle': 'Could not load the app',
  'app.loadFailedHint': 'Check the internet and try again.',
  'app.dataError': 'Could not load data',

  'toast.needUpi': 'Add your UPI ID in Settings first',
  'toast.noOpenBills': 'No open bills for this party',
  'toast.reminderOpened': 'WhatsApp opened — send the message to {name}',
  'toast.statementOpened': 'WhatsApp opened — send the account to {name}',
  'toast.pdfShared': 'PDF sent to {name}',
  'toast.pdfDownloaded': 'PDF downloaded — attach it in the WhatsApp chat',
  'toast.pdfFailed': 'Could not share the PDF',
  'toast.partyAdded': '{name} added',
  'toast.billAdded': 'Bill {no} added',
  'toast.billUpdated': 'Bill {no} updated',
  'toast.billDeleted': 'Bill {no} deleted',
  'toast.paymentSaved': 'Payment recorded',
  'toast.paymentUpdated': 'Payment updated',
  'toast.paymentDeleted': 'Payment deleted',
  'toast.settingsSaved': 'Settings saved',

  'modal.addParty': 'Add party',
  'modal.newBill': 'New credit bill — {name}',
  'modal.payment': 'Payment received — {name}',
  'modal.editBill': 'Edit bill — {no}',
  'modal.editPayment': 'Edit payment — {name}',
  'modal.deleteBill': 'Delete bill — {no}',
  'modal.deletePayment': 'Delete payment — {name}',
  'modal.close': 'Close',

  'dash.title': 'Today',
  'dash.subtitle': '{date} · {parties} parties · {late} with late dues',
  'dash.addParty': '+ Add party',
  'dash.totalOutstanding': 'Total outstanding',
  'dash.totalOutstandingSub': 'All unpaid bills',
  'dash.overdue': 'Overdue',
  'dash.overdueSub': '{n} parties late',
  'dash.dueSoon': 'Due in 7 days',
  'dash.dueSoonSub': '{n} bills coming up',
  'dash.collected': 'Collected this month',
  'dash.collectedSub': 'Payments received',
  'dash.followTitle': 'Who to follow up first',
  'dash.followSub': 'Ranked by overdue days, credit limit use and amount at risk.',
  'dash.overLimit': 'Credit limit crossed',
  'dash.openBills': '{n} open bills',
  'dash.daysLate': '{n} days late',
  'dash.overdueMobile': '{amount} overdue · {days} days late',
  'dash.whatsappTitle': 'Open WhatsApp with this party’s outstanding message',
  'dash.empty': 'No parties yet. Tap + Add party to start.',
  'dash.ageingTitle': 'How old is the udhar',
  'dash.ageingSub': 'How long your money has been stuck.',
  'dash.recentPayments': 'Recent payments',
  'dash.noPayments': 'No payments yet.',
  'dash.reminderLog': 'Message log',
  'dash.reminderStatement': 'Account sent',
  'dash.reminderBill': 'Bill reminder sent',
  'dash.noReminders': 'No messages sent yet.',

  'ageing.notDue': 'Not due yet',
  'ageing.d1_15': '1–15 days',
  'ageing.d16_30': '16–30 days',
  'ageing.d31_60': '31–60 days',
  'ageing.d60': '60+ days',

  'table.party': 'Party',
  'table.outstanding': 'Outstanding',
  'table.overdue': 'Overdue',
  'table.priority': 'Priority',
  'table.actions': 'Actions',
  'table.bill': 'Bill',
  'table.billDate': 'Bill date',
  'table.dueDate': 'Due date',
  'table.amount': 'Amount',
  'table.paid': 'Paid',
  'table.balance': 'Balance',
  'table.status': 'Status',

  'btn.whatsapp': 'WhatsApp',
  'btn.paymentReceived': 'Payment received',
  'btn.remind': 'Remind',

  'cust.title': 'Parties',
  'cust.subtitle': 'Party-wise dues and credit limit.',
  'cust.search': 'Search name or phone',
  'cust.add': '+ Add party',
  'cust.noLimit': 'No limit set',
  'cust.open': 'Open',
  'cust.empty': 'No parties yet.',
  'cust.noMatch': 'No party matches your search.',
  'cust.late': '{amount} overdue',
  'cust.onTime': 'On time',
  'cust.limit': 'Credit limit',

  'detail.back': '← All parties',
  'detail.since': '{phone} · Party since {date}',
  'detail.addBill': '+ Add bill',
  'detail.downloadPdf': 'Download PDF',
  'detail.preparing': 'Preparing…',
  'detail.pdfWhatsapp': 'PDF on WhatsApp',
  'detail.recordPayment': 'Payment received',
  'detail.outstanding': 'Outstanding',
  'detail.overdue': 'Overdue',
  'detail.creditLimit': 'Credit limit',
  'detail.creditAvailable': 'Credit available',
  'detail.overLimit':
    'Credit limit crossed by {amount}. Do not give more credit until this party pays.',
  'detail.bills': 'Bills',
  'detail.reminded': 'Reminded {when}',
  'detail.remindTitle': 'Send this bill reminder on WhatsApp',
  'detail.settled': 'Settled',
  'detail.emptyBills': 'No bills yet. Tap + Add bill to add one.',
  'detail.billLine': 'Bill {billDate} · Due {dueDate}',
  'detail.amountLine': 'Amount {amount} · Paid {paid}',
  'detail.paymentHistory': 'Payment history',
  'detail.received': 'received',
  'detail.noPayments': 'No payments yet.',
  'detail.remindersSent': 'Messages sent',
  'detail.reminderStatement': 'Full account',
  'detail.reminderBill': 'Bill reminder',
  'detail.noReminders': 'No messages yet.',

  'status.overdue': 'Overdue',
  'status.due soon': 'Due soon',
  'status.upcoming': 'Upcoming',
  'status.paid': 'Paid',

  'method.UPI': 'UPI',
  'method.Cash': 'Cash',
  'method.Bank': 'Bank',
  'method.Cheque': 'Cheque',

  'prio.callToday': 'Call today',
  'prio.high': 'High',
  'prio.medium': 'Medium',
  'prio.low': 'Low',
  'prio.late': '{days} days overdue',
  'prio.totalLeft': 'total {amount} left',
  'prio.notDue': 'Not due yet',
  'prio.noDues': 'No open dues',
  'prio.limitFull': 'Credit limit full ({used} of {limit})',

  'form.cancel': 'Cancel',
  'form.busy': 'Saving…',
  'form.partyName': 'Party / firm name',
  'form.partyNamePh': 'e.g. Sharma Electricals',
  'form.whatsapp': 'WhatsApp number (10 digits)',
  'form.creditLimit': 'Credit limit (₹)',
  'form.creditLimitHint': 'Maximum credit you want to give this party.',
  'form.addParty': 'Add party',
  'form.billNo': 'Bill number',
  'form.billNoPh': 'e.g. SE-1042',
  'form.amount': 'Amount (₹)',
  'form.billDate': 'Bill date',
  'form.dueDate': 'Payment due date',
  'form.noteOptionalBill': 'Note (optional)',
  'form.notePhBill': 'Goods / items',
  'form.addBill': 'Add bill',
  'form.saveBillChanges': 'Save bill changes',
  'form.editBillHint': 'Old amount and date will be replaced. The account will update at once.',
  'form.savePaymentChanges': 'Save payment changes',
  'form.editPaymentHint': 'This payment is linked to bill {no}. The account will update at once.',
  'form.againstBill': 'Against bill {no} · balance {amount}',
  'form.oldestFirst': 'Applied to the oldest unpaid bills first.',
  'form.amountReceived': 'Amount received (₹)',
  'form.method': 'Method',
  'form.paymentDate': 'Payment date',
  'form.noteOptional': 'Note (optional)',
  'form.notePhPayment': 'e.g. UPI ref number',
  'form.savePayment': 'Save payment',

  'set.title': 'Business settings',
  'set.subtitle': 'These details go into WhatsApp messages and UPI payment links.',
  'set.businessName': 'Business name',
  'set.upiId': 'UPI ID',
  'set.upiHint': 'UPI number where you get money, e.g. 9876543210@upi',
  'set.phone': 'Business phone (optional)',
  'set.save': 'Save settings',

  'btn.edit': 'Edit',
  'btn.delete': 'Delete',
  'confirm.deleteBillTitle': 'Delete this bill?',
  'confirm.deleteBillBody': 'Bill {no} of {amount} will be removed. The account will update at once. This cannot be undone.',
  'confirm.deleteBillYes': 'Yes, delete bill',
  'confirm.deletePaymentTitle': 'Delete this payment?',
  'confirm.deletePaymentBody': 'Payment of {amount} will be removed. The bill balance will go up. This cannot be undone.',
  'confirm.deletePaymentYes': 'Yes, delete payment',
  'confirm.cancel': 'Cancel',
  'confirm.deleting': 'Deleting…',
}

const hi = {
  brandSub: 'उधार खाता',
  'nav.home': 'होम',
  'nav.parties': 'पार्टी',
  'nav.settings': 'सेटिंग',
  'nav.logout': 'बाहर निकलें',
  'lang.label': 'भाषा',

  'login.title': 'अपना खाता खोलें',
  'login.username': 'यूज़रनेम',
  'login.password': 'पासवर्ड',
  'login.busy': 'रुकिए…',
  'login.submit': 'लॉग इन करें',
  'login.failed': 'लॉग इन नहीं हो पाया',

  'app.loading': 'रुकिए…',
  'app.loadFailedTitle': 'ऐप नहीं खुल पाया',
  'app.loadFailedHint': 'इंटरनेट जांचें और फिर कोशिश करें.',
  'app.dataError': 'जानकारी नहीं आई',

  'toast.needUpi': 'पहले सेटिंग में अपना UPI ID डालें',
  'toast.noOpenBills': 'इस पार्टी का कोई बकाया बिल नहीं है',
  'toast.reminderOpened': 'WhatsApp खुल गया — {name} को मैसेज भेजें',
  'toast.statementOpened': 'WhatsApp खुल गया — {name} को हिसाब भेजें',
  'toast.pdfShared': 'PDF {name} को भेज दी गई',
  'toast.pdfDownloaded': 'PDF डाउनलोड हो गई — अब WhatsApp में अटैच करके भेजें',
  'toast.pdfFailed': 'PDF नहीं भेज पाए',
  'toast.partyAdded': '{name} जुड़ गई',
  'toast.billAdded': 'बिल {no} जुड़ गया',
  'toast.billUpdated': 'बिल {no} सुधार दिया',
  'toast.billDeleted': 'बिल {no} हट गया',
  'toast.paymentSaved': 'पैसे जमा हो गए',
  'toast.paymentUpdated': 'पैसे का रिकॉर्ड सुधार दिया',
  'toast.paymentDeleted': 'पैसे का रिकॉर्ड हट गया',
  'toast.settingsSaved': 'जानकारी सेव हो गई',

  'modal.addParty': 'नई पार्टी जोड़ें',
  'modal.newBill': 'नया उधार बिल — {name}',
  'modal.payment': 'पैसे मिले — {name}',
  'modal.editBill': 'बिल सुधारें — {no}',
  'modal.editPayment': 'पैसे सुधारें — {name}',
  'modal.deleteBill': 'बिल हटाएं — {no}',
  'modal.deletePayment': 'पैसे हटाएं — {name}',
  'modal.close': 'बंद करें',

  'dash.title': 'आज का हाल',
  'dash.subtitle': '{date} · {parties} पार्टी · {late} की उधारी देर से',
  'dash.addParty': '+ नई पार्टी',
  'dash.totalOutstanding': 'कुल बकाया',
  'dash.totalOutstandingSub': 'सारे बिना भुगतान बिल',
  'dash.overdue': 'देर से बाकी',
  'dash.overdueSub': '{n} पार्टी देर से',
  'dash.dueSoon': '7 दिन में देना है',
  'dash.dueSoonSub': '{n} बिल आने वाले',
  'dash.collected': 'इस महीने मिले पैसे',
  'dash.collectedSub': 'जमा हुए पैसे',
  'dash.followTitle': 'किससे पहले पैसे मांगें',
  'dash.followSub': 'जिनकी उधारी सबसे ज़्यादा दिन से बाकी है, वो ऊपर हैं।',
  'dash.overLimit': 'उधार सीमा से ज़्यादा',
  'dash.openBills': '{n} बिल बाकी',
  'dash.daysLate': '{n} दिन देर',
  'dash.overdueMobile': '{amount} देर से · {days} दिन',
  'dash.whatsappTitle': 'WhatsApp पर बकाया का मैसेज भेजें',
  'dash.empty': 'अभी कोई पार्टी नहीं है। ऊपर + नई पार्टी दबाकर शुरू करें।',
  'dash.ageingTitle': 'उधार कितने दिन पुराना है',
  'dash.ageingSub': 'पैसे कब से फंसे हुए हैं।',
  'dash.recentPayments': 'हाल में मिले पैसे',
  'dash.noPayments': 'अभी कोई पैसे नहीं मिले.',
  'dash.reminderLog': 'भेजे गए मैसेज',
  'dash.reminderStatement': 'पूरा हिसाब भेजा',
  'dash.reminderBill': 'बिल का मैसेज भेजा',
  'dash.noReminders': 'अभी कोई मैसेज नहीं भेजा.',

  'ageing.notDue': 'अभी समय है',
  'ageing.d1_15': '1–15 दिन',
  'ageing.d16_30': '16–30 दिन',
  'ageing.d31_60': '31–60 दिन',
  'ageing.d60': '60+ दिन',

  'table.party': 'पार्टी',
  'table.outstanding': 'बकाया',
  'table.overdue': 'देर से बाकी',
  'table.priority': 'कितनी ज़रूरी',
  'table.actions': 'क्या करें',
  'table.bill': 'बिल नंबर',
  'table.billDate': 'बिल की तारीख',
  'table.dueDate': 'देने की तारीख',
  'table.amount': 'रकम',
  'table.paid': 'मिले',
  'table.balance': 'बाकी',
  'table.status': 'हालत',

  'btn.whatsapp': 'WhatsApp',
  'btn.paymentReceived': 'पैसे मिले',
  'btn.remind': 'याद दिलाएं',

  'cust.title': 'पार्टी',
  'cust.subtitle': 'हर पार्टी का बकाया और उधार की सीमा।',
  'cust.search': 'नाम या नंबर खोजें',
  'cust.add': '+ नई पार्टी',
  'cust.noLimit': 'सीमा तय नहीं',
  'cust.open': 'खोलें',
  'cust.empty': 'अभी कोई पार्टी नहीं।',
  'cust.noMatch': 'कोई पार्टी नहीं मिली।',
  'cust.late': '{amount} देर से',
  'cust.onTime': 'समय पर',
  'cust.limit': 'उधार सीमा',

  'detail.back': '← सारी पार्टी',
  'detail.since': '{phone} · जुड़े: {date}',
  'detail.addBill': '+ नया बिल',
  'detail.downloadPdf': 'PDF डाउनलोड',
  'detail.preparing': 'बन रही है…',
  'detail.pdfWhatsapp': 'WhatsApp पर PDF',
  'detail.recordPayment': 'पैसे मिले',
  'detail.outstanding': 'कुल बकाया',
  'detail.overdue': 'देर से बाकी',
  'detail.creditLimit': 'उधार सीमा',
  'detail.creditAvailable': 'और उधार दे सकते हैं',
  'detail.overLimit':
    'सीमा से {amount} ज़्यादा उधार हो गया है। जब तक पैसे नहीं मिलते, और उधार न दें।',
  'detail.bills': 'बिल',
  'detail.reminded': 'मैसेज भेजा: {when}',
  'detail.remindTitle': 'WhatsApp पर इस बिल का मैसेज भेजें',
  'detail.settled': 'पूरा मिल गया',
  'detail.emptyBills': 'अभी कोई बिल नहीं। ऊपर + नया बिल दबाकर जोड़ें।',
  'detail.billLine': 'बिल {billDate} · देना {dueDate}',
  'detail.amountLine': 'रकम {amount} · मिले {paid}',
  'detail.paymentHistory': 'मिले पैसों का हिसाब',
  'detail.received': 'मिले',
  'detail.noPayments': 'अभी कोई पैसे नहीं मिले.',
  'detail.remindersSent': 'भेजे गए मैसेज',
  'detail.reminderStatement': 'पूरा हिसाब',
  'detail.reminderBill': 'बिल का मैसेज',
  'detail.noReminders': 'अभी कोई मैसेज नहीं भेजा.',

  'status.overdue': 'देर हो गई',
  'status.due soon': 'जल्दी देना है',
  'status.upcoming': 'समय है',
  'status.paid': 'पूरा मिल गया',

  'method.UPI': 'UPI',
  'method.Cash': 'नकद',
  'method.Bank': 'बैंक',
  'method.Cheque': 'चेक',

  'prio.callToday': 'आज फ़ोन करें',
  'prio.high': 'ज़्यादा ज़रूरी',
  'prio.medium': 'ठीक-ठाक',
  'prio.low': 'कम ज़रूरी',
  'prio.late': '{days} दिन से पैसे बाकी',
  'prio.totalLeft': 'कुल {amount} बाकी',
  'prio.notDue': 'अभी समय है',
  'prio.noDues': 'कोई उधार नहीं',
  'prio.limitFull': 'उधार सीमा पूरी ({used} / {limit})',

  'form.cancel': 'रद्द करें',
  'form.busy': 'रुकिए…',
  'form.partyName': 'पार्टी का नाम',
  'form.partyNamePh': 'जैसे: शर्मा इलेक्ट्रिकल्स',
  'form.whatsapp': 'WhatsApp नंबर (10 अंक)',
  'form.creditLimit': 'कितना उधार दे सकते हैं (₹)',
  'form.creditLimitHint': 'इस पार्टी को आप आखिर तक कितने रुपये उधार दे सकते हैं।',
  'form.addParty': 'पार्टी जोड़ें',
  'form.billNo': 'बिल नंबर',
  'form.billNoPh': 'जैसे: SE-1042',
  'form.amount': 'रकम (₹)',
  'form.billDate': 'बिल की तारीख',
  'form.dueDate': 'पैसे कब तक मिलेंगे',
  'form.noteOptionalBill': 'किस चीज़ का (जरूरी नहीं)',
  'form.notePhBill': 'जैसे: तार, स्विच',
  'form.addBill': 'बिल जोड़ें',
  'form.saveBillChanges': 'बिल सुधारें',
  'form.editBillHint': 'पुरानी रकम और तारीख बदल जाएगी। हिसाब तुरंत अपने आप बदल जाएगा।',
  'form.savePaymentChanges': 'पैसे सुधारें',
  'form.editPaymentHint': 'यह पैसे बिल {no} में जुड़े हैं। हिसाब तुरंत अपने आप बदल जाएगा।',
  'form.againstBill': 'बिल {no} · बाकी {amount}',
  'form.oldestFirst': 'पहले पुराने बिल में पैसे जुड़ेंगे।',
  'form.amountReceived': 'कितने पैसे मिले (₹)',
  'form.method': 'पैसे कैसे मिले',
  'form.paymentDate': 'पैसे कब मिले',
  'form.noteOptional': 'नोट (जरूरी नहीं)',
  'form.notePhPayment': 'जैसे: UPI नंबर',
  'form.savePayment': 'पैसे जमा करें',

  'set.title': 'दुकान की जानकारी',
  'set.subtitle': 'यह जानकारी WhatsApp मैसेज और UPI भुगतान लिंक में जाती है।',
  'set.businessName': 'दुकान का नाम',
  'set.upiId': 'UPI ID',
  'set.upiHint': 'जिस UPI नंबर पर पैसे आते हैं, जैसे 9876543210@upi',
  'set.phone': 'दुकान का फोन (जरूरी नहीं)',
  'set.save': 'सेव करें',

  'btn.edit': 'सुधारें',
  'btn.delete': 'हटाएं',
  'confirm.deleteBillTitle': 'यह बिल हटाएं?',
  'confirm.deleteBillBody': 'बिल {no} (रकम {amount}) हट जाएगा। हिसाब तुरंत अपने आप बदल जाएगा। यह वापस नहीं आएगा।',
  'confirm.deleteBillYes': 'हाँ, बिल हटाएं',
  'confirm.deletePaymentTitle': 'यह पैसे हटाएं?',
  'confirm.deletePaymentBody': '{amount} के पैसे का रिकॉर्ड हट जाएगा। बिल का बकाया बढ़ जाएगा। यह वापस नहीं आएगा।',
  'confirm.deletePaymentYes': 'हाँ, पैसे हटाएं',
  'confirm.cancel': 'रद्द करें',
  'confirm.deleting': 'हट रहा है…',
}

export const DICT = { en, hi }

export function getLang() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'hi' ? 'hi' : 'en'
  } catch {
    return 'en'
  }
}

function storeLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // storage not available
  }
}

export function translate(lang, key, vars) {
  let text = (DICT[lang] && DICT[lang][key]) ?? DICT.en[key] ?? key
  if (vars) {
    for (const name of Object.keys(vars)) {
      text = text.replaceAll(`{${name}}`, String(vars[name]))
    }
  }
  return text
}

export const LangContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (key, vars) => translate('en', key, vars),
})

export function useLang() {
  return useContext(LangContext)
}

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(getLang)

  const setLang = useCallback((next) => {
    const value = next === 'hi' ? 'hi' : 'en'
    storeLang(value)
    document.documentElement.lang = value
    setLangState(value)
  }, [])

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, setLang],
  )

  return createElement(LangContext.Provider, { value }, children)
}
