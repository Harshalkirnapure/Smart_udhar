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
const DATABASE_URL = process.env.DATABASE_URL || ''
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

// ---------- database adapter (Postgres on Render, SQLite locally) ----------
const asId = (v) => (v == null ? undefined : Number(v))

// Convert "?" placeholders to "$1, $2, ..." for Postgres.
function toPgSql(sql) {
  let i = 0
  return sql.replace(/\?/g, () => `$${++i}`)
}

async function createDb() {
  if (DATABASE_URL) {
    const { default: pg } = await import('pg')
    const useSsl = /render\.com|sslmode=require/i.test(DATABASE_URL)
    const pool = new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    })
    const client = await pool.connect()
    client.release()

    await pool.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        business_name TEXT NOT NULL,
        upi_id TEXT NOT NULL,
        phone TEXT
      );
      CREATE TABLE IF NOT EXISTS customers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        credit_limit DOUBLE PRECISION NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS bills (
        id SERIAL PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        bill_no TEXT NOT NULL,
        amount DOUBLE PRECISION NOT NULL,
        bill_date TEXT NOT NULL,
        due_date TEXT NOT NULL,
        note TEXT
      );
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
        amount DOUBLE PRECISION NOT NULL,
        method TEXT NOT NULL DEFAULT 'UPI',
        paid_at TEXT NOT NULL,
        note TEXT
      );
      CREATE TABLE IF NOT EXISTS reminders (
        id SERIAL PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        bill_id INTEGER,
        kind TEXT NOT NULL,
        sent_at TEXT NOT NULL
      );
    `)

    const wrap = (q) => ({
      all: async (sql, params = []) => (await q(toPgSql(sql), params)).rows,
      get: async (sql, params = []) => (await q(toPgSql(sql), params)).rows[0],
      run: async (sql, params = []) => {
        const res = await q(toPgSql(sql), params)
        return { id: asId(res.rows[0]?.id) }
      },
    })

    return {
      kind: 'postgres',
      ...wrap((sql, params) => pool.query(sql, params)),
      async tx(fn) {
        const c = await pool.connect()
        try {
          await c.query('BEGIN')
          const out = await fn(wrap((sql, params) => c.query(sql, params)))
          await c.query('COMMIT')
          return out
        } catch (err) {
          await c.query('ROLLBACK')
          throw err
        } finally {
          c.release()
        }
      },
    }
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
  const sqlite = new DatabaseSync(DB_PATH)
  sqlite.exec(`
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

  return {
    kind: 'sqlite',
    path: DB_PATH,
    async all(sql, params = []) {
      return sqlite.prepare(sql).all(...params)
    },
    async get(sql, params = []) {
      return sqlite.prepare(sql).get(...params)
    },
    async run(sql, params = []) {
      const stmt = sqlite.prepare(sql)
      if (/returning\b/i.test(sql)) {
        const row = stmt.get(...params)
        return { id: asId(row?.id) }
      }
      const r = stmt.run(...params)
      return { id: asId(r.lastInsertRowid) }
    },
    async tx(fn) {
      sqlite.exec('BEGIN')
      try {
        const out = await fn(this)
        sqlite.exec('COMMIT')
        return out
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    },
  }
}

const db = await createDb()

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
async function seedIfEmpty() {
  const settingsCount = Number((await db.get('SELECT COUNT(*) AS n FROM settings')).n)
  const customerCount = Number((await db.get('SELECT COUNT(*) AS n FROM customers')).n)

  if (settingsCount === 0) {
    await db.run('INSERT INTO settings (id, business_name, upi_id, phone) VALUES (1, ?, ?, ?)', [
      'Shree Ganesh Traders',
      'shreeganesh@upi',
      '9876543210',
    ])
  }
  if (customerCount > 0) return

  const today = todayISO()
  const addCustomer = (name, phone, limit) =>
    db.run('INSERT INTO customers (name, phone, credit_limit, created_at) VALUES (?, ?, ?, ?) RETURNING id', [
      name,
      phone,
      limit,
      today,
    ])
  const addBill = (customerId, billNo, amount, billDate, dueDate, note) =>
    db.run(
      'INSERT INTO bills (customer_id, bill_no, amount, bill_date, due_date, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      [customerId, billNo, amount, billDate, dueDate, note],
    )
  const addPayment = (customerId, billId, amount, method, paidAt, note) =>
    db.run(
      'INSERT INTO payments (customer_id, bill_id, amount, method, paid_at, note) VALUES (?, ?, ?, ?, ?, ?)',
      [customerId, billId, amount, method, paidAt, note],
    )

  const customers = [
    { name: 'ABC Traders', phone: '9812345678', limit: 60000 },
    { name: 'Om Enterprises', phone: '9922334455', limit: 40000 },
    { name: 'Sharma Electricals', phone: '9876543210', limit: 100000 },
    { name: 'Verma Hardware', phone: '9765432109', limit: 75000 },
  ]
  const ids = {}
  for (const c of customers) {
    const r = await addCustomer(c.name, c.phone, c.limit)
    ids[c.name] = r.id
  }

  // ABC Traders: 25 days overdue, partly paid
  let r = await addBill(ids['ABC Traders'], 'AT-208', 45000, addDays(today, -40), addDays(today, -25), 'Wires & switches')
  await addPayment(ids['ABC Traders'], r.id, 10000, 'UPI', addDays(today, -5), 'Part payment')

  // Om Enterprises: paid on time
  r = await addBill(ids['Om Enterprises'], 'OE-511', 18000, addDays(today, -10), addDays(today, -4), 'MCB boxes')
  await addPayment(ids['Om Enterprises'], r.id, 18000, 'Cash', addDays(today, -2), 'Full payment')

  // Sharma Electricals: one due soon, one small overdue
  await addBill(ids['Sharma Electricals'], 'SE-1041', 32000, addDays(today, -18), addDays(today, 2), 'LED panels')
  await addBill(ids['Sharma Electricals'], 'SE-1038', 14000, addDays(today, -35), addDays(today, -5), 'Fans')

  // Verma Hardware: old dues + one upcoming, partly paid
  r = await addBill(ids['Verma Hardware'], 'VH-77', 12000, addDays(today, -55), addDays(today, -45), 'Pipes & fittings')
  await addPayment(ids['Verma Hardware'], r.id, 4000, 'UPI', addDays(today, -3), 'Part payment')
  await addBill(ids['Verma Hardware'], 'VH-81', 22000, addDays(today, -22), addDays(today, -12), 'Pumps')
  await addBill(ids['Verma Hardware'], 'VH-85', 9000, addDays(today, -4), addDays(today, 6), 'Cables')
}
await seedIfEmpty()

// ---------- shared queries ----------
const BILL_ROWS_SQL = `
  SELECT b.*, c.name AS customer_name, c.phone AS customer_phone, c.credit_limit AS customer_credit_limit,
    COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id), 0) AS paid,
    (SELECT MAX(r.sent_at) FROM reminders r WHERE r.bill_id = b.id) AS last_reminder
  FROM bills b
  JOIN customers c ON c.id = b.customer_id
`

function withBalance(bill) {
  return { ...bill, paid: round2(bill.paid), balance: round2(bill.amount - bill.paid) }
}

async function buildOverview() {
  const today = todayISO()
  const settings = (await db.get('SELECT * FROM settings WHERE id = 1')) || null
  const customers = await db.all('SELECT * FROM customers ORDER BY LOWER(name)')
  const bills = (await db.all(BILL_ROWS_SQL)).map(withBalance)
  const payments = await db.all(
    `SELECT p.*, c.name AS customer_name FROM payments p JOIN customers c ON c.id = p.customer_id
     ORDER BY p.paid_at DESC, p.id DESC LIMIT 12`,
  )
  const reminders = await db.all(
    `SELECT r.*, c.name AS customer_name FROM reminders r JOIN customers c ON c.id = r.customer_id
     ORDER BY r.sent_at DESC, r.id DESC LIMIT 12`,
  )
  const lastReminderByCustomer = await db.all(
    'SELECT customer_id, MAX(sent_at) AS last FROM reminders GROUP BY customer_id',
  )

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
  for (const p of await db.all('SELECT amount, paid_at FROM payments')) {
    if (p.paid_at >= monthStart) totals.collectedThisMonth += p.amount
  }
  for (const key of Object.keys(totals)) totals[key] = round2(totals[key])
  for (const bucket of ageing) bucket.amount = round2(bucket.amount)

  const reminderMap = new Map(lastReminderByCustomer.map((r) => [Number(r.customer_id), r.last]))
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
      lastReminderAt: reminderMap.get(Number(c.id)) || null,
    }
  })
  totals.overdueCustomers = Math.round(totals.overdueCustomers)

  return { today, settings, totals, ageing, customers: customerRows, recentPayments: payments, recentReminders: reminders }
}

async function getCustomerData(id) {
  const customer = await db.get('SELECT * FROM customers WHERE id = ?', [Number(id)])
  if (!customer) return null
  const today = todayISO()
  const bills = (await db.all(BILL_ROWS_SQL))
    .filter((b) => b.customer_id === customer.id)
    .map(withBalance)
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
  const payments = await db.all(
    `SELECT p.*, b.bill_no FROM payments p LEFT JOIN bills b ON b.id = p.bill_id
     WHERE p.customer_id = ? ORDER BY p.paid_at DESC, p.id DESC`,
    [customer.id],
  )
  const reminders = await db.all(
    'SELECT * FROM reminders WHERE customer_id = ? ORDER BY sent_at DESC, id DESC LIMIT 10',
    [customer.id],
  )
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
  res.json({ ok: true, service: 'smart-udhar-api', db: db.kind, time: new Date().toISOString() })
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
  const r = await db.run(
    'INSERT INTO customers (name, phone, credit_limit, created_at) VALUES (?, ?, ?, ?) RETURNING id',
    [name, cleanPhone, creditLimit, todayISO()],
  )
  res.status(201).json({ id: r.id })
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
    const settings = (await db.get('SELECT * FROM settings WHERE id = 1')) || {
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
  const customer = await db.get('SELECT * FROM customers WHERE id = ?', [Number(req.params.id)])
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
  const dup = await db.get('SELECT id FROM bills WHERE customer_id = ? AND bill_no = ?', [customer.id, billNo])
  if (dup) return res.status(409).json({ error: `Bill ${billNo} already exists for this party`, error_hi: `इस पार्टी का बिल ${billNo} पहले से है` })
  const r = await db.run(
    'INSERT INTO bills (customer_id, bill_no, amount, bill_date, due_date, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
    [customer.id, billNo, amount, billDate, dueDate, note || null],
  )
  res.status(201).json({ id: r.id })
})

app.post('/api/customers/:id/payments', async (req, res) => {
  const customer = await db.get('SELECT * FROM customers WHERE id = ?', [Number(req.params.id)])
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  const amount = round2(req.body.amount)
  const method = ['UPI', 'Cash', 'Bank', 'Cheque'].includes(req.body.method) ? req.body.method : 'UPI'
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.paid_at || '')) ? req.body.paid_at : todayISO()
  const note = String(req.body.note || '').trim()
  if (!(amount > 0)) return res.status(400).json({ error: 'Payment amount must be more than 0', error_hi: 'पैसे 0 से ज़्यादा लिखें' })

  const openBills = (await db.all(BILL_ROWS_SQL))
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

  const allocations = await db.tx(async (tx) => {
    let left = amount
    const list = []
    for (const bill of targets) {
      if (left <= 0.005) break
      const take = round2(Math.min(left, bill.balance))
      await tx.run(
        'INSERT INTO payments (customer_id, bill_id, amount, method, paid_at, note) VALUES (?, ?, ?, ?, ?, ?)',
        [customer.id, bill.id, take, method, paidAt, note || null],
      )
      list.push({ bill_id: bill.id, bill_no: bill.bill_no, amount: take })
      left = round2(left - take)
    }
    return list
  })
  res.status(201).json({ allocations })
})

app.post('/api/bills/:id/reminder', async (req, res) => {
  const bill = await db.get('SELECT * FROM bills WHERE id = ?', [Number(req.params.id)])
  if (!bill) return res.status(404).json({ error: 'Bill not found', error_hi: 'बिल नहीं मिला' })
  await db.run('INSERT INTO reminders (customer_id, bill_id, kind, sent_at) VALUES (?, ?, ?, ?)', [
    bill.customer_id,
    bill.id,
    'bill',
    new Date().toISOString(),
  ])
  res.status(201).json({ ok: true })
})

app.post('/api/customers/:id/reminder', async (req, res) => {
  const customer = await db.get('SELECT * FROM customers WHERE id = ?', [Number(req.params.id)])
  if (!customer) return res.status(404).json({ error: 'Party not found', error_hi: 'पार्टी नहीं मिली' })
  await db.run('INSERT INTO reminders (customer_id, bill_id, kind, sent_at) VALUES (?, ?, ?, ?)', [
    customer.id,
    null,
    'statement',
    new Date().toISOString(),
  ])
  res.status(201).json({ ok: true })
})

app.put('/api/settings', async (req, res) => {
  const businessName = String(req.body.business_name || '').trim()
  const upiId = String(req.body.upi_id || '').trim()
  const phone = String(req.body.phone || '').trim()
  if (!businessName) return res.status(400).json({ error: 'Business name is required', error_hi: 'दुकान का नाम लिखें' })
  if (!upiId) return res.status(400).json({ error: 'UPI ID is required for payment links', error_hi: 'UPI ID डालें, तभी भुगतान लिंक बनेगा' })
  await db.run(
    `INSERT INTO settings (id, business_name, upi_id, phone) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET business_name = excluded.business_name, upi_id = excluded.upi_id, phone = excluded.phone`,
    [businessName, upiId, phone || null],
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Udhar server running on port ${PORT}`)
  console.log(db.kind === 'postgres' ? 'Database: Postgres' : `SQLite database: ${db.path}`)
})
