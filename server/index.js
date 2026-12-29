import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildStatementPdf } from './statement.js'
import { createToken, verifyToken, passwordMatches } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const dataDir = path.join(root, 'data')
fs.mkdirSync(dataDir, { recursive: true })

// ---------- environment ----------
const isProd = process.env.NODE_ENV === 'production'
const PORT = Number(process.env.PORT || process.env.SMART_UDHAR_PORT) || 5175
const DB_PATH = process.env.DB_PATH || path.join(dataDir, 'smart-udhar.db')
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
if (!isProd && !process.env.ADMIN_PASSWORD) {
  console.warn('Dev login: username admin / password admin123 (set ADMIN_PASSWORD to change).')
}

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
const db = new DatabaseSync(DB_PATH)
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    business_name TEXT NOT NULL,
    upi_id TEXT NOT NULL,
    phone TEXT
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    credit_limit REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    bill_no TEXT NOT NULL,
    amount REAL NOT NULL,
    bill_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    note TEXT
  );
  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
    amount REAL NOT NULL,
    method TEXT NOT NULL DEFAULT 'UPI',
    paid_at TEXT NOT NULL,
    note TEXT
  );
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    bill_id INTEGER,
    kind TEXT NOT NULL,
    sent_at TEXT NOT NULL
  );
`)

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
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// ---------- seed demo data ----------
function seedIfEmpty() {
  const settingsCount = db.prepare('SELECT COUNT(*) AS n FROM settings').get().n
  const customerCount = db.prepare('SELECT COUNT(*) AS n FROM customers').get().n
  if (settingsCount === 0) {
    db.prepare('INSERT INTO settings (id, business_name, upi_id, phone) VALUES (1, ?, ?, ?)').run(
      'Shree Ganesh Traders',
      'shreeganesh@upi',
      '9876543210',
    )
  }
  if (customerCount > 0) return

  const today = todayISO()
  const addCustomer = db.prepare('INSERT INTO customers (name, phone, credit_limit, created_at) VALUES (?, ?, ?, ?)')
  const addBill = db.prepare(
    'INSERT INTO bills (customer_id, bill_no, amount, bill_date, due_date, note) VALUES (?, ?, ?, ?, ?, ?)',
  )
  const addPayment = db.prepare(
    'INSERT INTO payments (customer_id, bill_id, amount, method, paid_at, note) VALUES (?, ?, ?, ?, ?, ?)',
  )

  const customers = [
    { name: 'ABC Traders', phone: '9812345678', limit: 60000 },
    { name: 'Om Enterprises', phone: '9922334455', limit: 40000 },
    { name: 'Sharma Electricals', phone: '9876543210', limit: 100000 },
    { name: 'Verma Hardware', phone: '9765432109', limit: 75000 },
  ]
  const ids = {}
  for (const c of customers) {
    const r = addCustomer.run(c.name, c.phone, c.limit, today)
    ids[c.name] = Number(r.lastInsertRowid)
  }

  // ABC Traders: 25 days overdue, partly paid
  let r = addBill.run(ids['ABC Traders'], 'AT-208', 45000, addDays(today, -40), addDays(today, -25), 'Wires & switches')
  addPayment.run(ids['ABC Traders'], Number(r.lastInsertRowid), 10000, 'UPI', addDays(today, -5), 'Part payment')

  // Om Enterprises: paid on time
  r = addBill.run(ids['Om Enterprises'], 'OE-511', 18000, addDays(today, -10), addDays(today, -4), 'MCB boxes')
  addPayment.run(ids['Om Enterprises'], Number(r.lastInsertRowid), 18000, 'Cash', addDays(today, -2), 'Full payment')

  // Sharma Electricals: one due soon, one small overdue
  addBill.run(ids['Sharma Electricals'], 'SE-1041', 32000, addDays(today, -18), addDays(today, 2), 'LED panels')
  addBill.run(ids['Sharma Electricals'], 'SE-1038', 14000, addDays(today, -35), addDays(today, -5), 'Fans')

  // Verma Hardware: old dues + one upcoming, partly paid
  r = addBill.run(ids['Verma Hardware'], 'VH-77', 12000, addDays(today, -55), addDays(today, -45), 'Pipes & fittings')
  addPayment.run(ids['Verma Hardware'], Number(r.lastInsertRowid), 4000, 'UPI', addDays(today, -3), 'Part payment')
  addBill.run(ids['Verma Hardware'], 'VH-81', 22000, addDays(today, -22), addDays(today, -12), 'Pumps')
  addBill.run(ids['Verma Hardware'], 'VH-85', 9000, addDays(today, -4), addDays(today, 6), 'Cables')
}
seedIfEmpty()

// ---------- shared queries ----------
const billRowsStmt = db.prepare(`
  SELECT b.*, c.name AS customer_name, c.phone AS customer_phone, c.credit_limit AS customer_credit_limit,
    COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id), 0) AS paid,
    (SELECT MAX(r.sent_at) FROM reminders r WHERE r.bill_id = b.id) AS last_reminder
  FROM bills b
  JOIN customers c ON c.id = b.customer_id
`)

function withBalance(bill) {
  return { ...bill, paid: round2(bill.paid), balance: round2(bill.amount - bill.paid) }
}

function buildOverview() {
  const today = todayISO()
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() || null
  const customers = db.prepare('SELECT * FROM customers ORDER BY name COLLATE NOCASE').all()
  const bills = billRowsStmt.all().map(withBalance)
  const payments = db
    .prepare(
      `SELECT p.*, c.name AS customer_name FROM payments p JOIN customers c ON c.id = p.customer_id
       ORDER BY p.paid_at DESC, p.id DESC LIMIT 12`,
    )
    .all()
  const reminders = db
    .prepare(
      `SELECT r.*, c.name AS customer_name FROM reminders r JOIN customers c ON c.id = r.customer_id
       ORDER BY r.sent_at DESC, r.id DESC LIMIT 12`,
    )
    .all()
  const lastReminderByCustomer = db
    .prepare('SELECT customer_id, MAX(sent_at) AS last FROM reminders GROUP BY customer_id')
    .all()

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
  for (const p of db.prepare('SELECT amount, paid_at FROM payments').all()) {
    if (p.paid_at >= monthStart) totals.collectedThisMonth += p.amount
  }
  for (const key of Object.keys(totals)) totals[key] = round2(totals[key])
  for (const bucket of ageing) bucket.amount = round2(bucket.amount)

  const reminderMap = new Map(lastReminderByCustomer.map((r) => [r.customer_id, r.last]))
  const customerRows = customers.map((c) => {
    const myBills = bills.filter((b) => b.customer_id === c.id && b.balance > 0.005)
    const overdueBills = myBills.filter((b) => b.due_date < today)
    const outstanding = round2(myBills.reduce((s, b) => s + b.balance, 0))
    const overdue = round2(overdueBills.reduce((s, b) => s + b.balance, 0))
    const maxOverdueDays = overdueBills.reduce((m, b) => Math.max(m, diffDays(b.due_date, today)), 0)
    if (overdue > 0) totals.overdueCustomers += 1
    return {
      id: c.id,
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
      lastReminderAt: reminderMap.get(c.id) || null,
    }
  })
  totals.overdueCustomers = Math.round(totals.overdueCustomers)

  return { today, settings, totals, ageing, customers: customerRows, recentPayments: payments, recentReminders: reminders }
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
  res.json({ ok: true, service: 'smart-udhar-api', time: new Date().toISOString() })
})

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim()
  const password = String(req.body?.password || '')
  if (username !== ADMIN_USERNAME || !passwordMatches(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Wrong username or password', error_hi: 'यूज़रनेम या पासवर्ड गलत है' })
  }
  const token = createToken({ sub: username, role: 'owner' }, JWT_SECRET)
  res.json({ token, username })
})

// Every other API route needs a valid token.
const publicPaths = new Set(['/api/health', '/api/auth/login'])
app.use('/api', (req, res, next) => {
  if (publicPaths.has(req.path)) return next()
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const user = verifyToken(token, JWT_SECRET)
  if (!user) return res.status(401).json({ error: 'Please log in again', error_hi: 'फिर से लॉग इन करें' })
  req.user = user
  next()
})

app.get('/api/overview', (req, res) => {
  res.json(buildOverview())
})

app.post('/api/customers', (req, res) => {
  const name = String(req.body.name || '').trim()
  const phone = String(req.body.phone || '').trim()
  const creditLimit = round2(req.body.credit_limit)
  if (!name) return res.status(400).json({ error: 'Party name is required', error_hi: 'पार्टी का नाम लिखें' })
  if (!/^\d{10,12}$/.test(phone.replace(/\D/g, ''))) {
    return res.status(400).json({ error: 'Enter a valid 10-digit mobile number', error_hi: '10 अंकों का सही मोबाइल नंबर डालें' })
  }
  const cleanPhone = phone.replace(/\D/g, '').slice(-10)
  if (creditLimit < 0) return res.status(400).json({ error: 'Credit limit cannot be negative', error_hi: 'उधार सीमा माइनस नहीं हो सकती' })
  const r = db
    .prepare('INSERT INTO customers (name, phone, credit_limit, created_at) VALUES (?, ?, ?, ?)')
    .run(name, cleanPhone, creditLimit, todayISO())
  res.status(201).json({ id: Number(r.lastInsertRowid) })
})

function getCustomerData(id) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id)
  if (!customer) return null
  const today = todayISO()
  const bills = billRowsStmt
    .all()
    .filter((b) => b.customer_id === customer.id)
    .map(withBalance)
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
  const payments = db
    .prepare(
      `SELECT p.*, b.bill_no FROM payments p LEFT JOIN bills b ON b.id = p.bill_id
       WHERE p.customer_id = ? ORDER BY p.paid_at DESC, p.id DESC`,
    )
    .all(customer.id)
  const reminders = db
    .prepare('SELECT * FROM reminders WHERE customer_id = ? ORDER BY sent_at DESC, id DESC LIMIT 10')
    .all(customer.id)
  const openBills = bills.filter((b) => b.balance > 0.005)
  const outstanding = round2(openBills.reduce((s, b) => s + b.balance, 0))
  const overdue = round2(openBills.filter((b) => b.due_date < today).reduce((s, b) => s + b.balance, 0))
  return { today, customer, bills, payments, reminders, outstanding, overdue }
}

app.get('/api/customers/:id', (req, res) => {
  const data = getCustomerData(req.params.id)
  if (!data) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  res.json(data)
})

app.get('/api/customers/:id/statement.pdf', async (req, res) => {
  try {
    const data = getCustomerData(req.params.id)
    if (!data) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() || {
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

app.post('/api/customers/:id/bills', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id)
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
  const dup = db.prepare('SELECT id FROM bills WHERE customer_id = ? AND bill_no = ?').get(customer.id, billNo)
  if (dup) return res.status(409).json({ error: `Bill ${billNo} already exists for this party`, error_hi: `इस पार्टी का बिल ${billNo} पहले से है` })
  const r = db
    .prepare('INSERT INTO bills (customer_id, bill_no, amount, bill_date, due_date, note) VALUES (?, ?, ?, ?, ?, ?)')
    .run(customer.id, billNo, amount, billDate, dueDate, note || null)
  res.status(201).json({ id: Number(r.lastInsertRowid) })
})

app.post('/api/customers/:id/payments', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id)
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  const amount = round2(req.body.amount)
  const method = ['UPI', 'Cash', 'Bank', 'Cheque'].includes(req.body.method) ? req.body.method : 'UPI'
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.paid_at || '')) ? req.body.paid_at : todayISO()
  const note = String(req.body.note || '').trim()
  if (!(amount > 0)) return res.status(400).json({ error: 'Payment amount must be more than 0', error_hi: 'पैसे 0 से ज़्यादा लिखें' })

  const openBills = billRowsStmt
    .all()
    .filter((b) => b.customer_id === customer.id)
    .map(withBalance)
    .filter((b) => b.balance > 0.005)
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

  const insert = db.prepare(
    'INSERT INTO payments (customer_id, bill_id, amount, method, paid_at, note) VALUES (?, ?, ?, ?, ?, ?)',
  )
  let left = amount
  const allocations = []
  db.exec('BEGIN')
  try {
    for (const bill of targets) {
      if (left <= 0.005) break
      const take = round2(Math.min(left, bill.balance))
      insert.run(customer.id, bill.id, take, method, paidAt, note || null)
      allocations.push({ bill_id: bill.id, bill_no: bill.bill_no, amount: take })
      left = round2(left - take)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  res.status(201).json({ allocations })
})

app.post('/api/bills/:id/reminder', (req, res) => {
  const bill = db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id)
  if (!bill) return res.status(404).json({ error: 'Bill not found', error_hi: 'बिल नहीं मिला' })
  db.prepare('INSERT INTO reminders (customer_id, bill_id, kind, sent_at) VALUES (?, ?, ?, ?)').run(
    bill.customer_id,
    bill.id,
    'bill',
    new Date().toISOString(),
  )
  res.status(201).json({ ok: true })
})

app.post('/api/customers/:id/reminder', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id)
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  db.prepare('INSERT INTO reminders (customer_id, bill_id, kind, sent_at) VALUES (?, ?, ?, ?)').run(
    customer.id,
    null,
    'statement',
    new Date().toISOString(),
  )
  res.status(201).json({ ok: true })
})

app.put('/api/settings', (req, res) => {
  const businessName = String(req.body.business_name || '').trim()
  const upiId = String(req.body.upi_id || '').trim()
  const phone = String(req.body.phone || '').trim()
  if (!businessName) return res.status(400).json({ error: 'Business name is required', error_hi: 'दुकान का नाम लिखें' })
  if (!upiId) return res.status(400).json({ error: 'UPI ID is required for payment links', error_hi: 'UPI ID डालें, तभी भुगतान लिंक बनेगा' })
  db.prepare(
    `INSERT INTO settings (id, business_name, upi_id, phone) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET business_name = excluded.business_name, upi_id = excluded.upi_id, phone = excluded.phone`,
  ).run(businessName, upiId, phone || null)
  res.json({ ok: true })
})

// ---------- static frontend ----------
const dist = path.join(root, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Udhar server running on port ${PORT}`)
  console.log(`SQLite database: ${DB_PATH}`)
})
