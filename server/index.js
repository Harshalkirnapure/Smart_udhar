import express from 'express'
import { MongoClient } from 'mongodb'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildStatementPdf } from './statement.js'
import { createToken, verifyToken, passwordMatches, hashPassword, verifyPassword } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

// ---------- environment ----------
const isProd = process.env.NODE_ENV === 'production'
const PORT = Number(process.env.PORT || process.env.SMART_UDHAR_PORT) || 5175
const MONGODB_URI = process.env.MONGODB_URI || ''
const MONGODB_DB = process.env.MONGODB_DB || 'smart_udhar'
const JWT_SECRET = process.env.JWT_SECRET || (isProd ? '' : 'dev-only-secret-change-me')
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (isProd ? '' : 'admin123')
const CORS_ORIGINS = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean)

if (isProd && (!JWT_SECRET || !ADMIN_PASSWORD)) {
  console.error('Missing required env vars: set JWT_SECRET and ADMIN_PASSWORD in production.')
  process.exit(1)
}
if (!MONGODB_URI) {
  console.error('Missing required env var: set MONGODB_URI (MongoDB Atlas connection string).')
  process.exit(1)
}
if (!isProd && !process.env.ADMIN_PASSWORD) {
  console.warn('Dev login: username admin / password admin123 (set ADMIN_PASSWORD to change).')
}

// ---------- database (MongoDB Atlas) ----------
const asId = (v) => (v == null ? undefined : Number(v))
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 15000 })
await client.connect()
const mdb = client.db(MONGODB_DB)
const settingsCol = mdb.collection('settings')
const customersCol = mdb.collection('customers')
const billsCol = mdb.collection('bills')
const paymentsCol = mdb.collection('payments')
const remindersCol = mdb.collection('reminders')
const countersCol = mdb.collection('counters')
const usersCol = mdb.collection('users')

async function nextId(name, session) {
  const r = await countersCol.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', ...(session ? { session } : {}) },
  )
  return Number(r.seq)
}

const clean = (doc) => {
  if (!doc) return null
  const { _id, ...rest } = doc
  return { id: _id, ...rest }
}

// ---------- date helpers ----------
function todayISO() {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}
function diffDays(fromISO, toISO) {
  return Math.round((new Date(toISO + 'T00:00:00') - new Date(fromISO + 'T00:00:00')) / 86400000)
}

// ---------- seed demo data ----------
async function seedIfEmpty() {
  if ((await settingsCol.countDocuments()) === 0) {
    await settingsCol.updateOne(
      { _id: 1 },
      { $setOnInsert: { business_name: 'Shree Ganesh Traders', upi_id: 'shreeganesh@upi', phone: '9876543210' } },
      { upsert: true },
    )
  }
  if ((await customersCol.countDocuments()) > 0) return

  const today = todayISO()
  const addCustomer = async (name, phone, limit) =>
    nextId('customers').then((id) =>
      customersCol.insertOne({ _id: id, name, phone, credit_limit: limit, created_at: today }),
    ).then((r) => r.insertedId)
  const addBill = (customerId, billNo, amount, billDate, dueDate, note) =>
    nextId('bills').then((id) =>
      billsCol.insertOne({ _id: id, customer_id: customerId, bill_no: billNo, amount, bill_date: billDate, due_date: dueDate, note }),
    ).then((r) => r.insertedId)
  const addPayment = (customerId, billId, amount, method, paidAt, note) =>
    nextId('payments').then((id) =>
      paymentsCol.insertOne({ _id: id, customer_id: customerId, bill_id: billId, amount, method, paid_at: paidAt, note }),
    )

  const customers = [
    { name: 'ABC Traders', phone: '9812345678', limit: 60000 },
    { name: 'Om Enterprises', phone: '9922334455', limit: 40000 },
    { name: 'Sharma Electricals', phone: '9876543210', limit: 100000 },
    { name: 'Verma Hardware', phone: '9765432109', limit: 75000 },
  ]
  const ids = {}
  for (const c of customers) {
    ids[c.name] = await addCustomer(c.name, c.phone, c.limit)
  }

  // ABC Traders: 25 days overdue, partly paid
  let r = await addBill(ids['ABC Traders'], 'AT-208', 45000, addDays(today, -40), addDays(today, -25), 'Wires & switches')
  await addPayment(ids['ABC Traders'], r, 10000, 'UPI', addDays(today, -5), 'Part payment')

  // Om Enterprises: paid on time
  r = await addBill(ids['Om Enterprises'], 'OE-511', 18000, addDays(today, -10), addDays(today, -4), 'MCB boxes')
  await addPayment(ids['Om Enterprises'], r, 18000, 'Cash', addDays(today, -2), 'Full payment')

  // Sharma Electricals: one due soon, one small overdue
  await addBill(ids['Sharma Electricals'], 'SE-1041', 32000, addDays(today, -18), addDays(today, 2), 'LED panels')
  await addBill(ids['Sharma Electricals'], 'SE-1038', 14000, addDays(today, -35), addDays(today, -5), 'Fans')

  // Verma Hardware: old dues + one upcoming, partly paid
  r = await addBill(ids['Verma Hardware'], 'VH-77', 12000, addDays(today, -55), addDays(today, -45), 'Pipes & fittings')
  await addPayment(ids['Verma Hardware'], r, 4000, 'UPI', addDays(today, -3), 'Part payment')
  await addBill(ids['Verma Hardware'], 'VH-81', 22000, addDays(today, -22), addDays(today, -12), 'Pumps')
  await addBill(ids['Verma Hardware'], 'VH-85', 9000, addDays(today, -4), addDays(today, 6), 'Cables')
}
await seedIfEmpty()

// ---------- accounts ----------
const envAdminId = ADMIN_USERNAME.trim().toLowerCase()
const cleanUser = (u) =>
  u ? { username: u._id, name: u.name || u._id, role: u.role || 'staff', created_at: u.created_at || null } : null
const publicUser = (u) => ({ username: u._id, name: u.name || u._id, role: u.role || 'staff' })

// The owner account comes from env vars. Create it in the database on first start.
async function ensureOwner() {
  const existing = await usersCol.findOne({ _id: envAdminId })
  if (!existing) {
    await usersCol.insertOne({
      _id: envAdminId,
      name: 'Owner',
      role: 'owner',
      password_hash: hashPassword(ADMIN_PASSWORD),
      token_ver: 1,
      created_at: todayISO(),
    })
  }
}
await ensureOwner()

// ---------- shared queries ----------
async function loadBills() {
  const [bills, customers, payments, reminders] = await Promise.all([
    billsCol.find().toArray(),
    customersCol.find().toArray(),
    paymentsCol.find().toArray(),
    remindersCol.find().toArray(),
  ])
  const customerMap = new Map(customers.map((c) => [c._id, c]))
  const paidByBill = new Map()
  for (const p of payments) {
    if (p.bill_id == null) continue
    paidByBill.set(p.bill_id, (paidByBill.get(p.bill_id) || 0) + p.amount)
  }
  const lastReminderByBill = new Map()
  for (const r of reminders) {
    if (r.bill_id == null) continue
    const prev = lastReminderByBill.get(r.bill_id)
    if (!prev || r.sent_at > prev) lastReminderByBill.set(r.bill_id, r.sent_at)
  }
  const rows = bills.map((b) => {
    const c = customerMap.get(b.customer_id)
    const paid = round2(paidByBill.get(b._id) || 0)
    return {
      ...clean(b),
      customer_name: c?.name,
      customer_phone: c?.phone,
      customer_credit_limit: c?.credit_limit,
      paid,
      balance: round2(b.amount - paid),
      last_reminder: lastReminderByBill.get(b._id) || null,
    }
  })
  return { rows, customers, payments, reminders }
}

async function buildOverview() {
  const today = todayISO()
  const settings = clean(await settingsCol.findOne({ _id: 1 })) || null
  const { rows: bills, customers, payments, reminders } = await loadBills()

  const sortedCustomers = customers.slice().sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
  const customerName = new Map(customers.map((c) => [c._id, c.name]))

  const recentPayments = payments
    .slice()
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at) || b._id - a._id)
    .slice(0, 12)
    .map((p) => ({ ...clean(p), customer_name: customerName.get(p.customer_id) }))
  const recentReminders = reminders
    .slice()
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at) || b._id - a._id)
    .slice(0, 12)
    .map((r) => ({ ...clean(r), customer_name: customerName.get(r.customer_id) }))

  const lastReminderByCustomer = new Map()
  for (const r of reminders) {
    const prev = lastReminderByCustomer.get(r.customer_id)
    if (!prev || r.sent_at > prev) lastReminderByCustomer.set(r.customer_id, r.sent_at)
  }

  const ageing = [
    { key: 'notDue', label: 'Not due yet', amount: 0 },
    { key: 'd1_15', label: '1–15 days', amount: 0 },
    { key: 'd16_30', label: '16–30 days', amount: 0 },
    { key: 'd31_60', label: '31–60 days', amount: 0 },
    { key: 'd60', label: '60+ days', amount: 0 },
  ]
  const totals = {
    outstanding: 0,
    overdue: 0,
    dueSoon: 0,
    dueSoonCount: 0,
    collectedThisMonth: 0,
    overdueCustomers: 0,
    customers: customers.length,
  }
  const monthStart = today.slice(0, 8) + '01'

  for (const bill of bills) {
    if (bill.balance <= 0.005) continue
    totals.outstanding += bill.balance
    if (bill.due_date < today) {
      const days = diffDays(bill.due_date, today)
      totals.overdue += bill.balance
      if (days <= 15) ageing[1].amount += bill.balance
      else if (days <= 30) ageing[2].amount += bill.balance
      else if (days <= 60) ageing[3].amount += bill.balance
      else ageing[4].amount += bill.balance
    } else {
      ageing[0].amount += bill.balance
      const days = diffDays(today, bill.due_date)
      if (days <= 7) {
        totals.dueSoon += bill.balance
        totals.dueSoonCount += 1
      }
    }
  }
  for (const p of payments) {
    if (p.paid_at >= monthStart) totals.collectedThisMonth += p.amount
  }
  for (const key of Object.keys(totals)) totals[key] = round2(totals[key])
  for (const bucket of ageing) bucket.amount = round2(bucket.amount)

  const customerRows = sortedCustomers.map((c) => {
    const myBills = bills.filter((b) => b.customer_id === c._id && b.balance > 0.005)
    const overdueBills = myBills.filter((b) => b.due_date < today)
    const outstanding = round2(myBills.reduce((s, b) => s + b.balance, 0))
    const overdue = round2(overdueBills.reduce((s, b) => s + b.balance, 0))
    const maxOverdueDays = overdueBills.reduce((m, b) => Math.max(m, diffDays(b.due_date, today)), 0)
    if (overdue > 0) totals.overdueCustomers += 1
    return {
      id: c._id,
      name: c.name,
      phone: c.phone,
      credit_limit: c.credit_limit,
      outstanding,
      overdue,
      maxOverdueDays,
      overdueCount: overdueBills.length,
      openBills: myBills
        .map((b) => ({
          id: b.id,
          bill_no: b.bill_no,
          bill_date: b.bill_date,
          due_date: b.due_date,
          amount: b.amount,
          paid: b.paid,
          balance: b.balance,
        }))
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      lastReminderAt: lastReminderByCustomer.get(c._id) || null,
    }
  })
  totals.overdueCustomers = Math.round(totals.overdueCustomers)

  return { today, settings, totals, ageing, customers: customerRows, recentPayments, recentReminders }
}

async function getCustomerData(id) {
  const customer = clean(await customersCol.findOne({ _id: Number(id) }))
  if (!customer) return null
  const today = todayISO()
  const { rows, customers } = await loadBills()
  const bills = rows
    .filter((b) => b.customer_id === customer.id)
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
  const billNo = new Map(customers.length ? rows.map((b) => [b.id, b.bill_no]) : [])
  const payments = (await paymentsCol.find({ customer_id: customer.id }).toArray())
    .map((p) => ({ ...clean(p), bill_no: p.bill_id == null ? null : billNo.get(p.bill_id) || null }))
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at) || b.id - a.id)
  const reminders = (await remindersCol.find({ customer_id: customer.id }).toArray())
    .map(clean)
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at) || b.id - a.id)
    .slice(0, 10)
  const openBills = bills.filter((b) => b.balance > 0.005)
  const outstanding = round2(openBills.reduce((s, b) => s + b.balance, 0))
  const overdue = round2(openBills.filter((b) => b.due_date < today).reduce((s, b) => s + b.balance, 0))
  return { today, customer, bills, payments, reminders, outstanding, overdue }
}

// ---------- API ----------
const app = express()
app.set('trust proxy', 1)
app.use(express.json())

// CORS: allow the configured frontend origins (and local dev origins).
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
app.use((req, res, next) => {
  const origin = req.headers.origin
  if (origin) {
    const allowed = CORS_ORIGINS.includes(origin) || (!isProd && LOCAL_ORIGIN_RE.test(origin))
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Max-Age', '86400')
    }
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'smart-udhar-api', db: 'mongodb', time: new Date().toISOString() })
})

app.post('/api/auth/login', async (req, res) => {
  const username = String(req.body?.username || '').trim()
  const password = String(req.body?.password || '')
  const id = username.toLowerCase()
  const user = await usersCol.findOne({ _id: id })
  let ok = Boolean(user && verifyPassword(password, user.password_hash))
  // The env password always works for the owner, so a forgotten password can be recovered.
  if (!ok && id === envAdminId && passwordMatches(password, ADMIN_PASSWORD)) {
    ok = true
    if (user) await usersCol.updateOne({ _id: id }, { $set: { password_hash: hashPassword(password) } })
  }
  if (!ok) {
    return res.status(401).json({ error: 'Wrong username or password', error_hi: 'यूज़रनेम या पासवर्ड गलत है' })
  }
  const account = user || (await usersCol.findOne({ _id: id }))
  const token = createToken(
    { sub: account._id, role: account.role || 'staff', name: account.name || account._id, ver: account.token_ver || 1 },
    JWT_SECRET,
  )
  res.json({ token, username: account._id, name: account.name || account._id, role: account.role || 'staff' })
})

// Every other API route needs a valid token and an existing account.
const publicPaths = new Set(['/api/health', '/api/auth/login'])
app.use('/api', async (req, res, next) => {
  if (publicPaths.has(req.path)) return next()
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const payload = verifyToken(token, JWT_SECRET)
  if (!payload) return res.status(401).json({ error: 'Please log in again', error_hi: 'फिर से लॉग इन करें' })
  const account = await usersCol.findOne({ _id: payload.sub })
  if (!account || (account.token_ver || 1) !== (payload.ver || 1)) {
    return res.status(401).json({ error: 'Please log in again', error_hi: 'फिर से लॉग इन करें' })
  }
  req.user = { username: account._id, role: account.role || 'staff', name: account.name || account._id }
  next()
})

const ownerOnly = (req, res, next) => {
  if (req.user?.role !== 'owner') {
    return res.status(403).json({ error: 'Only the owner can do this', error_hi: 'यह काम सिर्फ दुकान के मालिक कर सकते हैं' })
  }
  next()
}

// --- staff logins (owner only) ---
app.get('/api/users', ownerOnly, async (req, res) => {
  const users = await usersCol.find().toArray()
  users.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1
    return a._id.localeCompare(b._id)
  })
  res.json({ users: users.map(cleanUser) })
})

app.post('/api/users', ownerOnly, async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase()
  const name = String(req.body?.name || '').trim()
  const password = String(req.body?.password || '')
  if (!/^[a-z0-9._-]{3,20}$/.test(username)) {
    return res.status(400).json({
      error: 'Login name must be 3 to 20 letters or numbers, no spaces',
      error_hi: 'लॉगिन नाम 3 से 20 अक्षर या अंक का हो, बीच में जगह नहीं',
    })
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters', error_hi: 'पासवर्ड कम से कम 6 अक्षर का हो' })
  }
  if (await usersCol.findOne({ _id: username })) {
    return res.status(409).json({ error: 'This login name already exists', error_hi: 'यह लॉगिन नाम पहले से है' })
  }
  await usersCol.insertOne({
    _id: username,
    name: name || username,
    role: 'staff',
    password_hash: hashPassword(password),
    token_ver: 1,
    created_at: todayISO(),
  })
  res.status(201).json({ username })
})

// Change a password. The owner can reset any login. Others can change only their own.
app.put('/api/users/:username/password', async (req, res) => {
  const id = String(req.params.username || '').toLowerCase()
  const target = await usersCol.findOne({ _id: id })
  if (!target) return res.status(404).json({ error: 'Login not found', error_hi: 'यह लॉगिन नहीं मिला' })
  const isOwner = req.user.role === 'owner'
  const isSelf = req.user.username === id
  if (!isOwner && !isSelf) {
    return res.status(403).json({ error: 'You can change only your own password', error_hi: 'आप सिर्फ अपना पासवर्ड बदल सकते हैं' })
  }
  const password = String(req.body?.password || '')
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters', error_hi: 'पासवर्ड कम से कम 6 अक्षर का हो' })
  }
  if (isSelf) {
    const current = String(req.body?.current_password || '')
    const dbOk = verifyPassword(current, target.password_hash)
    const envOk = target._id === envAdminId && passwordMatches(current, ADMIN_PASSWORD)
    if (!dbOk && !envOk) {
      return res.status(400).json({ error: 'Current password is wrong', error_hi: 'पुराना पासवर्ड गलत है' })
    }
  }
  const nextVer = (target.token_ver || 1) + 1
  await usersCol.updateOne({ _id: id }, { $set: { password_hash: hashPassword(password), token_ver: nextVer } })
  if (isSelf) {
    const token = createToken(
      { sub: target._id, role: target.role || 'staff', name: target.name || target._id, ver: nextVer },
      JWT_SECRET,
    )
    return res.json({ ok: true, token })
  }
  res.json({ ok: true })
})

app.delete('/api/users/:username', ownerOnly, async (req, res) => {
  const id = String(req.params.username || '').toLowerCase()
  const target = await usersCol.findOne({ _id: id })
  if (!target) return res.status(404).json({ error: 'Login not found', error_hi: 'यह लॉगिन नहीं मिला' })
  if (target.role === 'owner') {
    return res.status(400).json({ error: 'The owner login cannot be deleted', error_hi: 'मालिक का लॉगिन हटाया नहीं जा सकता' })
  }
  await usersCol.deleteOne({ _id: id })
  res.json({ ok: true })
})

app.get('/api/overview', async (req, res) => {
  res.json(await buildOverview())
})

app.post('/api/customers', async (req, res) => {
  const name = String(req.body.name || '').trim()
  const phone = String(req.body.phone || '').trim()
  const creditLimit = round2(req.body.credit_limit)
  if (!name) return res.status(400).json({ error: 'Party name is required', error_hi: 'पार्टी का नाम लिखें' })
  if (!/^\d{10,12}$/.test(phone.replace(/\D/g, ''))) {
    return res.status(400).json({ error: 'Enter a valid 10-digit mobile number', error_hi: '10 अंकों का सही मोबाइल नंबर डालें' })
  }
  const cleanPhone = phone.replace(/\D/g, '').slice(-10)
  if (creditLimit < 0) return res.status(400).json({ error: 'Credit limit cannot be negative', error_hi: 'उधार सीमा माइनस नहीं हो सकती' })
  const id = await nextId('customers')
  await customersCol.insertOne({ _id: id, name, phone: cleanPhone, credit_limit: creditLimit, created_at: todayISO() })
  res.status(201).json({ id })
})

app.get('/api/customers/:id', async (req, res) => {
  const data = await getCustomerData(req.params.id)
  if (!data) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  res.json(data)
})

app.get('/api/customers/:id/statement.pdf', async (req, res) => {
  try {
    const data = await getCustomerData(req.params.id)
    if (!data) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
    const settings = clean(await settingsCol.findOne({ _id: 1 })) || {
      business_name: 'Smart Udhar',
      upi_id: '',
      phone: null,
    }
    const pdf = await buildStatementPdf({ ...data, settings })
    const safeName = data.customer.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'customer'
    res.setHeader('Content-Type', 'application/pdf')
    const disposition = req.query.inline ? 'inline' : 'attachment'
    res.setHeader('Content-Disposition', `${disposition}; filename="Statement-${safeName}-${data.today}.pdf"`)
    res.setHeader('Content-Length', pdf.length)
    res.send(pdf)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Could not create statement PDF', error_hi: 'PDF नहीं बन पाई' })
  }
})

app.post('/api/customers/:id/bills', async (req, res) => {
  const customer = await customersCol.findOne({ _id: Number(req.params.id) })
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  const billNo = String(req.body.bill_no || '').trim()
  const amount = round2(req.body.amount)
  const billDate = String(req.body.bill_date || todayISO())
  const dueDate = String(req.body.due_date || '')
  const note = String(req.body.note || '').trim()
  if (!billNo) return res.status(400).json({ error: 'Bill number is required', error_hi: 'बिल नंबर लिखें' })
  if (!(amount > 0)) return res.status(400).json({ error: 'Amount must be more than 0', error_hi: 'रकम 0 से ज़्यादा होनी चाहिए' })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'Bill date and due date are required', error_hi: 'बिल की तारीख और देने की तारीख डालें' })
  }
  if (dueDate < billDate) return res.status(400).json({ error: 'Due date cannot be before bill date', error_hi: 'देने की तारीख बिल की तारीख से पहले नहीं हो सकती' })
  const dup = await billsCol.findOne({ customer_id: customer._id, bill_no: billNo })
  if (dup) return res.status(409).json({ error: `Bill ${billNo} already exists for this party`, error_hi: `इस पार्टी का बिल ${billNo} पहले से है` })
  const id = await nextId('bills')
  await billsCol.insertOne({
    _id: id,
    customer_id: customer._id,
    bill_no: billNo,
    amount,
    bill_date: billDate,
    due_date: dueDate,
    note: note || null,
  })
  res.status(201).json({ id })
})

app.post('/api/customers/:id/payments', async (req, res) => {
  const customer = await customersCol.findOne({ _id: Number(req.params.id) })
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  const amount = round2(req.body.amount)
  const method = ['UPI', 'Cash', 'Bank', 'Cheque'].includes(req.body.method) ? req.body.method : 'UPI'
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.paid_at || '')) ? req.body.paid_at : todayISO()
  const note = String(req.body.note || '').trim()
  if (!(amount > 0)) return res.status(400).json({ error: 'Payment amount must be more than 0', error_hi: 'पैसे 0 से ज़्यादा लिखें' })

  const { rows } = await loadBills()
  const openBills = rows
    .filter((b) => b.customer_id === customer._id && b.balance > 0.005)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id)

  const targetBillId = req.body.bill_id ? Number(req.body.bill_id) : null
  const targets = targetBillId ? openBills.filter((b) => b.id === targetBillId) : openBills
  if (targetBillId && targets.length === 0) {
    return res.status(400).json({ error: 'This bill is already paid or does not exist', error_hi: 'यह बिल पहले ही भर गया है या नहीं मिला' })
  }
  const totalOpen = round2(targets.reduce((s, b) => s + b.balance, 0))
  if (amount > totalOpen + 0.005) {
    return res.status(400).json({
      error: `Payment is more than the outstanding amount (left ₹${totalOpen.toFixed(0)})`,
      error_hi: `बकाया से ज़्यादा पैसे नहीं लिख सकते (बाकी ₹${totalOpen.toFixed(0)})`,
    })
  }

  let allocations = []
  const session = client.startSession()
  try {
    await session.withTransaction(async () => {
      allocations = []
      let left = amount
      for (const bill of targets) {
        if (left <= 0.005) break
        const take = round2(Math.min(left, bill.balance))
        const id = await nextId('payments', session)
        await paymentsCol.insertOne(
          {
            _id: id,
            customer_id: customer._id,
            bill_id: bill.id,
            amount: take,
            method,
            paid_at: paidAt,
            note: note || null,
          },
          { session },
        )
        allocations.push({ bill_id: bill.id, bill_no: bill.bill_no, amount: take })
        left = round2(left - take)
      }
    })
  } finally {
    await session.endSession()
  }
  res.status(201).json({ allocations })
})

app.put('/api/bills/:id', async (req, res) => {
  const bill = await billsCol.findOne({ _id: Number(req.params.id) })
  if (!bill) return res.status(404).json({ error: 'Bill not found', error_hi: 'बिल नहीं मिला' })
  const billNo = String(req.body.bill_no || '').trim()
  const amount = round2(req.body.amount)
  const billDate = String(req.body.bill_date || '')
  const dueDate = String(req.body.due_date || '')
  const note = String(req.body.note || '').trim()
  if (!billNo) return res.status(400).json({ error: 'Bill number is required', error_hi: 'बिल नंबर लिखें' })
  if (!(amount > 0)) return res.status(400).json({ error: 'Amount must be more than 0', error_hi: 'रकम 0 से ज़्यादा होनी चाहिए' })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'Bill date and due date are required', error_hi: 'बिल की तारीख और देने की तारीख डालें' })
  }
  if (dueDate < billDate) return res.status(400).json({ error: 'Due date cannot be before bill date', error_hi: 'देने की तारीख बिल की तारीख से पहले नहीं हो सकती' })
  const dup = await billsCol.findOne({ customer_id: bill.customer_id, bill_no: billNo, _id: { $ne: bill._id } })
  if (dup) return res.status(409).json({ error: `Bill ${billNo} already exists for this party`, error_hi: `इस पार्टी का बिल ${billNo} पहले से है` })
  const paidRows = await paymentsCol
    .aggregate([{ $match: { bill_id: bill._id } }, { $group: { _id: null, sum: { $sum: '$amount' } } }])
    .toArray()
  const paid = round2(paidRows[0]?.sum || 0)
  if (amount < paid - 0.005) {
    return res.status(400).json({
      error: `Amount cannot be less than the paid amount (₹${paid.toFixed(0)})`,
      error_hi: `रकम मिले पैसों (₹${paid.toFixed(0)}) से कम नहीं हो सकती`,
    })
  }
  await billsCol.updateOne(
    { _id: bill._id },
    { $set: { bill_no: billNo, amount, bill_date: billDate, due_date: dueDate, note: note || null } },
  )
  res.json({ ok: true })
})

app.delete('/api/bills/:id', async (req, res) => {
  const bill = await billsCol.findOne({ _id: Number(req.params.id) })
  if (!bill) return res.status(404).json({ error: 'Bill not found', error_hi: 'बिल नहीं मिला' })
  const payCount = await paymentsCol.countDocuments({ bill_id: bill._id })
  if (payCount > 0) {
    return res.status(409).json({
      error: 'This bill has payments. Delete those payments first.',
      error_hi: 'इस बिल में पैसे जुड़े हैं। पहले उन पैसे को हटाएं।',
    })
  }
  await billsCol.deleteOne({ _id: bill._id })
  res.json({ ok: true })
})

app.put('/api/payments/:id', async (req, res) => {
  const payment = await paymentsCol.findOne({ _id: Number(req.params.id) })
  if (!payment) return res.status(404).json({ error: 'Payment not found', error_hi: 'पैसे का रिकॉर्ड नहीं मिला' })
  const amount = round2(req.body.amount)
  const method = ['UPI', 'Cash', 'Bank', 'Cheque'].includes(req.body.method) ? req.body.method : payment.method
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.paid_at || '')) ? req.body.paid_at : payment.paid_at
  const note = String(req.body.note || '').trim()
  if (!(amount > 0)) return res.status(400).json({ error: 'Payment amount must be more than 0', error_hi: 'पैसे 0 से ज़्यादा लिखें' })
  if (payment.bill_id != null) {
    const bill = await billsCol.findOne({ _id: payment.bill_id })
    if (bill) {
      const otherRows = await paymentsCol
        .aggregate([
          { $match: { bill_id: bill._id, _id: { $ne: payment._id } } },
          { $group: { _id: null, sum: { $sum: '$amount' } } },
        ])
        .toArray()
      const otherPaid = round2(otherRows[0]?.sum || 0)
      if (amount + otherPaid > bill.amount + 0.005) {
        const left = Math.max(0, round2(bill.amount - otherPaid))
        return res.status(400).json({
          error: `Payment is more than the bill amount (max ₹${left.toFixed(0)})`,
          error_hi: `बिल की रकम से ज़्यादा पैसे नहीं लिख सकते (ज़्यादा से ज़्यादा ₹${left.toFixed(0)})`,
        })
      }
    }
  }
  await paymentsCol.updateOne(
    { _id: payment._id },
    { $set: { amount, method, paid_at: paidAt, note: note || null } },
  )
  res.json({ ok: true })
})

app.delete('/api/payments/:id', async (req, res) => {
  const payment = await paymentsCol.findOne({ _id: Number(req.params.id) })
  if (!payment) return res.status(404).json({ error: 'Payment not found', error_hi: 'पैसे का रिकॉर्ड नहीं मिला' })
  await paymentsCol.deleteOne({ _id: payment._id })
  res.json({ ok: true })
})

app.post('/api/bills/:id/reminder', async (req, res) => {
  const bill = await billsCol.findOne({ _id: Number(req.params.id) })
  if (!bill) return res.status(404).json({ error: 'Bill not found', error_hi: 'बिल नहीं मिला' })
  const id = await nextId('reminders')
  await remindersCol.insertOne({
    _id: id,
    customer_id: bill.customer_id,
    bill_id: bill._id,
    kind: 'bill',
    sent_at: new Date().toISOString(),
  })
  res.status(201).json({ ok: true })
})

app.post('/api/customers/:id/reminder', async (req, res) => {
  const customer = await customersCol.findOne({ _id: Number(req.params.id) })
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  const id = await nextId('reminders')
  await remindersCol.insertOne({
    _id: id,
    customer_id: customer._id,
    bill_id: null,
    kind: 'statement',
    sent_at: new Date().toISOString(),
  })
  res.status(201).json({ ok: true })
})

app.put('/api/settings', async (req, res) => {
  const businessName = String(req.body.business_name || '').trim()
  const upiId = String(req.body.upi_id || '').trim()
  const phone = String(req.body.phone || '').trim()
  if (!businessName) return res.status(400).json({ error: 'Business name is required', error_hi: 'दुकान का नाम लिखें' })
  if (!upiId) return res.status(400).json({ error: 'UPI ID is required for payment links', error_hi: 'UPI ID डालें, तभी भुगतान लिंक बनेगा' })
  await settingsCol.updateOne(
    { _id: 1 },
    { $set: { business_name: businessName, upi_id: upiId, phone: phone || null } },
    { upsert: true },
  )
  res.json({ ok: true })
})

// ---------- static frontend ----------
const dist = path.join(root, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')))
}

// Return JSON errors for any unexpected failure.
app.use((err, req, res, next) => {
  console.error(err)
  if (res.headersSent) return next(err)
  res.status(500).json({ error: 'Server error', error_hi: 'सर्वर में गड़बड़ी हुई' })
})

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Udhar server running on port ${PORT}`)
  console.log(`Database: MongoDB (${MONGODB_DB})`)
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    server.close()
    await client.close()
    process.exit(0)
  })
}
