import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { startDatabase } from './database.js'

const PASSWORD = 'correct-horse-battery'
const NEXT_YEAR = `${new Date().getFullYear() + 1}-06-30`

let database, pool, server, base
const people = {} // name -> client (logged in)
const ids = {}

// A tiny browser: remembers its cookie and sends JSON.
function client() {
  let cookie = ''
  const call = async (method, path, body, headers = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', cookie, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = response.headers.getSetCookie().at(-1)
    if (set) cookie = set.split(';')[0]
    const isJson = response.headers.get('content-type')?.includes('json')
    return { status: response.status, body: isJson ? await response.json() : await response.text() }
  }
  return {
    get: (path, headers) => call('GET', path, undefined, headers),
    post: (path, body = {}, headers) => call('POST', path, body, headers),
    patch: (path, body, headers) => call('PATCH', path, body, headers),
    put: (path, body, headers) => call('PUT', path, body, headers),
    delete: (path, headers) => call('DELETE', path, undefined, headers),
    cookie: () => cookie,
  }
}

const ok = (result, status = 200) => {
  assert.equal(result.status, status, JSON.stringify(result.body))
  return result.body
}

// First login with the temporary password, like a real new employee.
async function activate(email, temporaryPassword) {
  const c = client()
  const login = ok(await c.post('/api/auth/login', { email, password: temporaryPassword }))
  assert.equal(login.user.mustChangePassword, true)
  assert.equal((await c.get('/api/tasks')).status, 403)
  ok(await c.post('/api/auth/change-password', { currentPassword: temporaryPassword, newPassword: PASSWORD }))
  return c
}

async function hire(admin, name, extra = {}) {
  const email = `${name}@test.dev`
  const created = ok(await admin.post('/api/users', { name, email, position: 'Staff', ...extra }), 201)
  ids[name] = created.user.id
  people[name] = await activate(email, created.temporaryPassword)
}

const newTask = (by, assignedTo, extra = {}) =>
  by.post('/api/tasks', { title: 'Build page', dueDate: NEXT_YEAR, assignedTo, ...extra })

before(async () => {
  database = await startDatabase()
  Object.assign(process.env, {
    SEED_SUPER_ADMIN_NAME: 'Super', SEED_SUPER_ADMIN_EMAIL: 'super@test.dev',
    SEED_SUPER_ADMIN_PASSWORD: PASSWORD, SEED_COMPANY_NAME: 'Seed Co',
    SEED_COMPANY_ADMIN_EMAIL: 'seed@test.dev', SEED_COMPANY_ADMIN_PASSWORD: PASSWORD,
    SEED_EMPLOYEE_EMAIL: 'seedemp@test.dev', SEED_EMPLOYEE_PASSWORD: PASSWORD,
  })
  await database.run('src/scripts/run-migrations.js')
  await database.run('src/seeders/seed.js')
  await database.run('src/scripts/run-migrations.js') // every deploy runs it again

  pool = (await import('../src/config/db.js')).default
  const { default: app } = await import('../src/app.js')
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve) })
  base = `http://127.0.0.1:${server.address().port}`

  people.super = client()
  ok(await people.super.post('/api/auth/login', { email: 'super@test.dev', password: PASSWORD }))

  for (const [company, admin] of [['A', 'adminA'], ['B', 'adminB']]) {
    const created = ok(await people.super.post('/api/companies', {
      name: `Company ${company}`, adminName: admin, adminEmail: `${admin}@test.dev`,
    }), 201)
    ids[company] = created.company.id
    ids[admin] = created.user.id
    people[admin] = await activate(`${admin}@test.dev`, created.temporaryPassword)
  }

  for (const name of ['manager', 'lead', 'emma', 'omar', 'outsider']) await hire(people.adminA, name)
  await hire(people.adminB, 'bella')

  const team = async (kind, name, managerId) =>
    ok(await people.adminA.post('/api/teams', { kind, name, managerId }), 201).id
  ids.dev = await team('department', 'Development', ids.manager)
  ids.project = await team('project', 'Website', ids.manager)
  ids.hr = await team('department', 'HR')
  ids.teamB = ok(await people.adminB.post('/api/teams', { kind: 'department', name: 'Sales' }), 201).id

  const join = async (teamId, user, role) =>
    ok(await people.adminA.put(`/api/teams/${teamId}/members/${ids[user]}`, { role }))
  await join(ids.dev, 'lead', 'team_lead')
  await join(ids.dev, 'emma', 'member')
  await join(ids.dev, 'omar', 'member')
  await join(ids.hr, 'outsider', 'member')
})

after(async () => {
  server?.closeAllConnections()
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()))
  await pool?.end()
  await database?.stop()
})

test('login: wrong password and unknown email give the same answer', async () => {
  const a = await client().post('/api/auth/login', { email: 'emma@test.dev', password: 'nope' })
  const b = await client().post('/api/auth/login', { email: 'nobody@test.dev', password: 'nope' })
  assert.deepEqual([a.status, a.body], [b.status, b.body])
  assert.equal(a.status, 401)
  assert.equal((await client().get('/api/tasks')).status, 401)
})

test('login: repeated wrong passwords are stopped', async () => {
  const c = client()
  for (let i = 0; i < 10; i++) await c.post('/api/auth/login', { email: 'seedemp@test.dev', password: 'x' })
  assert.equal((await c.post('/api/auth/login', { email: 'seedemp@test.dev', password: PASSWORD })).status, 429)
})

test('companies are completely separated', async () => {
  const { id } = ok(await newTask(people.adminA, ids.emma), 201)
  const b = people.adminB
  const spoof = { 'X-Company-Id': ids.A }

  assert.equal((await b.get(`/api/tasks/${id}`)).status, 404)
  assert.equal((await b.get(`/api/tasks/${id}`, spoof)).status, 404)
  assert.equal((await b.patch(`/api/tasks/${id}`, { title: 'x' }, spoof)).status, 404)
  assert.equal((await b.delete(`/api/tasks/${id}`, spoof)).status, 404)
  assert.equal((await b.get(`/api/teams/${ids.dev}`, spoof)).status, 404)
  assert.equal((await b.get(`/api/chat/teams/${ids.dev}`)).status, 404)
  assert.equal((await b.post(`/api/chat/people/${ids.emma}`, { body: 'hi' })).status, 404)
  assert.equal((await b.patch(`/api/users/${ids.emma}`, { name: 'x' })).status, 404)
  assert.equal((await b.post(`/api/users/${ids.emma}/reset-password`)).status, 404)
  assert.equal((await b.put(`/api/teams/${ids.teamB}/members/${ids.emma}`, {})).status, 404)
  assert.equal((await newTask(b, ids.emma)).status, 404)
  assert.equal((await b.get('/api/companies')).status, 403)

  const users = ok(await b.get('/api/users', spoof)).users.map((u) => u.name)
  assert.deepEqual(users.sort(), ['adminB', 'bella'])
})

test('the database itself refuses to mix companies', async () => {
  await assert.rejects(
    pool.query('INSERT INTO team_members (team_id, user_id, company_id) VALUES ($1, $2, $3)',
      [ids.dev, ids.bella, ids.A]),
    { code: '23503' }
  )
})

test('super admin can work inside every company', async () => {
  const s = people.super
  assert.equal((await s.get('/api/tasks')).status, 400)
  const inA = { 'X-Company-Id': ids.A }
  const names = ok(await s.get('/api/users', inA)).users.map((u) => u.name)
  assert.ok(names.includes('emma') && !names.includes('bella'))
  ok(await s.get('/api/dashboard', inA))
  ok(await s.get('/api/dashboard/platform'))
  ok(await s.post('/api/tasks', { title: 'From HQ', dueDate: NEXT_YEAR, assignedTo: ids.emma }, inA), 201)
  ok(await s.post(`/api/chat/teams/${ids.dev}`, { body: 'Hello' }, inA), 201)
  assert.equal((await s.get(`/api/chat/people/${ids.emma}`, inA)).status, 403)
})

test('employees cannot use admin or manager functions', async () => {
  const { emma } = people
  assert.equal((await emma.get('/api/users')).status, 403)
  assert.equal((await emma.post('/api/users', { name: 'x', email: 'x@test.dev' })).status, 403)
  assert.equal((await emma.patch(`/api/users/${ids.emma}`, { role: 'company_admin' })).status, 403)
  assert.equal((await emma.post('/api/teams', { kind: 'group', name: 'x' })).status, 403)
  assert.equal((await emma.put(`/api/teams/${ids.dev}/members/${ids.emma}`, { role: 'manager' })).status, 403)
  assert.equal((await newTask(emma, ids.omar, { teamId: ids.dev })).status, 403)
  assert.equal((await emma.get(`/api/teams/${ids.hr}`)).status, 404)

  const { members } = ok(await emma.get(`/api/teams/${ids.dev}`))
  assert.ok(members.every((m) => !('completed' in m)), 'progress of colleagues must be hidden')
})

test('manager and team leader have the right limits', async () => {
  const { manager, lead } = people
  const member = (team, user) => `/api/teams/${team}/members/${ids[user]}`

  // only within their own teams
  assert.equal((await newTask(lead, ids.outsider, { teamId: ids.hr })).status, 404)
  assert.equal((await newTask(lead, ids.emma)).status, 403)
  assert.equal((await newTask(lead, ids.outsider, { teamId: ids.dev })).status, 400)
  assert.equal((await newTask(lead, ids.manager, { teamId: ids.dev })).status, 400)
  ok(await newTask(lead, ids.omar, { teamId: ids.dev }), 201)

  // roles
  assert.equal((await lead.put(member(ids.dev, 'emma'), { role: 'team_lead' })).status, 403)
  assert.equal((await manager.put(member(ids.dev, 'emma'), { role: 'manager' })).status, 403)
  assert.equal((await manager.delete(member(ids.dev, 'manager'))).status, 403)
  assert.equal((await manager.patch(`/api/teams/${ids.dev}`, { isArchived: true })).status, 403)

  // a manager adds people from their department to a project, but not strangers
  assert.equal((await manager.put(member(ids.project, 'outsider'), {})).status, 404)
  ok(await manager.put(member(ids.project, 'emma'), {}))
  ok(await manager.put(member(ids.project, 'emma'), { role: 'team_lead' }))
  const candidates = ok(await manager.get(`/api/teams/${ids.project}/candidates`)).users
  assert.deepEqual(candidates.map((u) => u.name), ['lead', 'omar'])

  assert.equal((await manager.post('/api/teams', { kind: 'department', name: 'x' })).status, 403)
  ok(await manager.post('/api/teams', { kind: 'group', name: 'Release crew' }), 201)
  assert.equal((await lead.post('/api/teams', { kind: 'group', name: 'y' })).status, 403)

  // open work blocks removal
  assert.equal((await manager.delete(member(ids.dev, 'omar'))).status, 409)
})

test('task workflow from assignment to done', async () => {
  const { manager, emma, omar } = people
  const { id } = ok(await newTask(manager, ids.emma, { teamId: ids.dev, title: 'Login page' }), 201)
  const status = (who, value, note) => who.post(`/api/tasks/${id}/status`, { status: value, note })

  // announced in the group, visible for colleagues, notification for Emma
  const chat = ok(await omar.get(`/api/chat/teams/${ids.dev}`))
  assert.ok(chat.messages.some((m) => m.taskId === id && m.taskTitle === 'Login page'))
  ok(await omar.get(`/api/tasks/${id}`))
  const bell = ok(await emma.get('/api/notifications'))
  assert.ok(bell.items.some((n) => n.link === `/tasks/${id}` && n.unread))

  assert.equal((await status(omar, 'accepted')).status, 403)
  assert.equal((await status(manager, 'accepted')).status, 403)
  assert.equal((await status(emma, 'completed')).status, 400)
  ok(await status(emma, 'accepted'))
  assert.equal((await manager.delete(`/api/tasks/${id}`)).status, 400)
  ok(await status(emma, 'active'))
  assert.equal((await status(emma, 'failed')).status, 400) // needs a reason
  ok(await emma.post(`/api/tasks/${id}/comments`, { body: 'Almost there' }), 201)
  ok(await status(emma, 'completed'))

  assert.equal((await manager.patch(`/api/tasks/${id}`, { title: 'x' })).status, 400)
  assert.equal((await status(emma, 'active')).status, 403)
  ok(await status(manager, 'active')) // reopened
  ok(await manager.patch(`/api/tasks/${id}`, { assignedTo: ids.omar }))

  const { task, activity } = ok(await omar.get(`/api/tasks/${id}`))
  assert.equal(task.status, 'new')
  assert.equal(task.assigneeId, ids.omar)
  assert.equal(task.dueDate, NEXT_YEAR)
  assert.deepEqual(activity.map((a) => a.kind),
    ['created', 'status', 'status', 'comment', 'status', 'status', 'assigned'])
  assert.ok(ok(await manager.get('/api/notifications')).items.some((n) => n.text === 'emma completed: Login page'))
})

test('task list: filters, search and counters', async () => {
  const { emma, adminA } = people
  const mine = ok(await emma.get('/api/tasks?view=mine'))
  assert.ok(mine.tasks.length && mine.tasks.every((t) => t.assigneeId === ids.emma))
  assert.equal(mine.counts.total, mine.tasks.length)
  ok(await emma.get('/api/tasks?view=mine&status=overdue&search=page&page=1'))
  const found = ok(await adminA.get(`/api/tasks?search=${encodeURIComponent('100%')}`))
  assert.equal(found.tasks.length, 0)
  assert.equal((await emma.get('/api/tasks?status=bogus')).status, 400)
  assert.equal((await emma.get("/api/tasks?teamId=1'%20OR%201=1")).status, 400)
})

test('private chat: replies, unread counter, privacy', async () => {
  const { emma, omar, adminA } = people
  ok(await emma.post(`/api/chat/people/${ids.omar}`, { body: 'Lunch?' }), 201)

  const list = ok(await omar.get('/api/chat'))
  assert.equal(list.people.find((p) => p.id === ids.emma).unread, 1)
  const { messages } = ok(await omar.get(`/api/chat/people/${ids.emma}`))
  ok(await omar.post(`/api/chat/people/${ids.emma}/read`))
  ok(await omar.post(`/api/chat/people/${ids.emma}`, { body: 'Yes', replyToId: messages[0].id }), 201)
  assert.equal(ok(await omar.get('/api/chat')).people[0].unread, 0)
  assert.equal(ok(await emma.get(`/api/chat/people/${ids.omar}`)).messages[1].replyBody, 'Lunch?')

  // admins do not see it, and a reply cannot quote another conversation
  assert.equal(ok(await adminA.get(`/api/chat/people/${ids.omar}`)).messages.length, 0)
  const stolen = await adminA.post(`/api/chat/people/${ids.omar}`, { body: 'x', replyToId: messages[0].id })
  assert.equal(stolen.status, 400)
})

test('live updates reach the right people', async () => {
  const listen = async (who) => {
    const abort = new AbortController()
    const response = await fetch(`${base}/api/live`, { headers: { cookie: who.cookie() }, signal: abort.signal })
    let received = ''
    const reading = (async () => {
      try { for await (const chunk of response.body) received += Buffer.from(chunk) } catch { /* closed */ }
    })()
    return { text: () => received, stop: async () => { abort.abort(); await reading } }
  }
  const [omar, bella] = await Promise.all([listen(people.omar), listen(people.bella)])
  ok(await people.emma.post(`/api/chat/people/${ids.omar}`, { body: 'secret text' }), 201)
  ok(await people.emma.get('/api/auth/me'))
  for (let i = 0; i < 50 && !omar.text().includes('message'); i++) await new Promise((r) => setTimeout(r, 20))
  await Promise.all([omar.stop(), bella.stop()])

  assert.ok(omar.text().includes('"type":"message"'))
  assert.ok(!omar.text().includes('secret text'))
  assert.ok(!bella.text().includes('"type"'))
})

test('blocking a person, a password reset and a suspended company log people out', async () => {
  const { adminA, adminB, outsider, bella } = people
  assert.equal((await adminA.patch(`/api/users/${ids.adminA}`, { isActive: false })).status, 400)

  ok(await adminA.patch(`/api/users/${ids.outsider}`, { isActive: false }))
  assert.equal((await outsider.get('/api/auth/me')).status, 401)
  ok(await adminA.patch(`/api/users/${ids.outsider}`, { isActive: true }))
  assert.equal((await outsider.get('/api/auth/me')).status, 401, 'old login must stay invalid')

  ok(await adminB.post(`/api/users/${ids.bella}/reset-password`))
  assert.equal((await bella.get('/api/auth/me')).status, 401)

  ok(await people.super.patch(`/api/companies/${ids.B}`, { status: 'suspended' }))
  assert.equal((await adminB.get('/api/auth/me')).status, 401)
  assert.equal((await client().post('/api/auth/login', { email: 'adminB@test.dev', password: PASSWORD })).status, 401)
  ok(await people.super.patch(`/api/companies/${ids.B}`, { status: 'active' }))
})

test('demo data can be added, used and removed', async () => {
  const count = async (table) => (await pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n
  const tables = ['companies', 'subscriptions', 'users', 'teams', 'team_members', 'tasks', 'task_activity', 'messages', 'notifications']
  const before = await Promise.all(tables.map(count))

  process.env.DEMO_PASSWORD = PASSWORD
  await database.run('src/seeders/demo.js')
  await assert.rejects(database.run('src/seeders/demo.js'), /already exists/)

  const maya = client()
  ok(await maya.post('/api/auth/login', { email: 'maya@nova-labs.example', password: PASSWORD }))
  const dashboard = ok(await maya.get('/api/dashboard'))
  assert.equal(dashboard.trend.length, 14)
  assert.equal(dashboard.trend.reduce((sum, day) => sum + day.count, 0), 4)
  assert.deepEqual(dashboard.teams.map((team) => team.name).sort(), ['Customer App', 'Development'])
  const ravi = client()
  ok(await ravi.post('/api/auth/login', { email: 'ravi@nova-labs.example', password: PASSWORD }))
  assert.equal(ok(await ravi.get('/api/notifications')).unreadMessages, 3)
  assert.ok(ok(await ravi.get('/api/tasks?view=mine')).counts.total > 0)

  await database.run('src/seeders/demo.js', 'remove')
  assert.deepEqual(await Promise.all(tables.map(count)), before)
})

test('bad input gives clean errors', async () => {
  const { adminA } = people
  assert.equal((await adminA.post('/api/users', { name: 'x', email: 'emma@test.dev' })).status, 409)
  assert.equal((await adminA.post('/api/users', { name: 'x', email: 'x@test.dev', role: 'super_admin' })).status, 400)
  assert.equal((await adminA.get('/api/tasks/123')).status, 400)
  assert.equal((await newTask(adminA, ids.emma, { dueDate: '2020-01-01' })).status, 400)
  assert.equal((await newTask(adminA, ids.emma, { dueDate: '2030-02-31' })).status, 400)
  assert.equal((await newTask(adminA, ids.emma, { title: { a: 1 } })).status, 400)
  assert.equal((await adminA.get('/api/nothing')).status, 404)
})
