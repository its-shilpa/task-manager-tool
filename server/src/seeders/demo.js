// Example companies, to see how TaskFlow works.
//
//   npm run demo          add the demo companies (asks nothing, changes nothing else)
//   npm run demo:remove   delete them again, with everything inside them
//
// All accounts share one random password, printed at the end. Choose your own
// with DEMO_PASSWORD. The emails end in ".example", which can never be real.
import { randomBytes, randomUUID } from 'node:crypto'
import pool, { transaction } from '../config/db.js'
import { hashPassword } from '../modules/auth/auth.service.js'
import { newPassword } from '../utils/validate.js'

const DAY = 24 * 3600 * 1000
const daysAgo = (days) => new Date(Date.now() - days * DAY)
const dateIn = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10)

// Tasks: [team, title, created by, for, status, priority, due in days, category, created days ago, finished days ago, comment]
// Chat:  [team, from, text, days ago, text it replies to]
const COMPANIES = [
  {
    slug: 'demo-nova-labs',
    name: 'Nova Labs',
    people: {
      asha: ['Asha Verma', 'Administrator', 'company_admin'],
      maya: ['Maya Iyer', 'Engineering Manager'],
      karan: ['Karan Singh', 'Senior Developer'],
      ravi: ['Ravi Patel', 'Frontend Developer'],
      neha: ['Neha Gupta', 'Backend Developer'],
      zoya: ['Zoya Khan', 'QA Engineer'],
      leena: ['Leena Das', 'HR Manager'],
      imran: ['Imran Ali', 'HR Executive'],
      tara: ['Tara Menon', 'UI/UX Designer'],
    },
    teams: {
      dev: ['department', 'Development', 'Builds and maintains all products.', { maya: 'manager', karan: 'team_lead', ravi: 'member', neha: 'member', zoya: 'member' }],
      hr: ['department', 'Human Resources', 'Hiring, onboarding and policies.', { leena: 'manager', imran: 'member' }],
      // Neha is a member in Development but team leader here: roles belong to a team
      app: ['project', 'Customer App', 'New mobile app for our customers.', { maya: 'manager', neha: 'team_lead', ravi: 'member', tara: 'member' }],
      release: ['group', 'Release Crew', 'People who prepare the monthly release.', { karan: 'manager', ravi: 'member', zoya: 'member' }],
    },
    tasks: [
      ['app', 'Design onboarding screens', 'maya', 'tara', 'completed', 'high', -8, 'Design', 15, 9, 'Final screens are ready for development.'],
      ['app', 'Build onboarding screens', 'neha', 'ravi', 'active', 'high', 3, 'Development', 7, null, 'Two of four screens are finished.'],
      ['app', 'Push notification service', 'maya', 'neha', 'active', 'urgent', -1, 'Development', 6, null, 'Waiting for the certificate. I expect it tomorrow.'],
      ['app', 'App icon and store pictures', 'neha', 'tara', 'accepted', 'medium', 6, 'Design', 2],
      ['app', 'Write privacy text for the store', 'maya', 'ravi', 'new', 'low', 10, 'Documentation', 1],
      ['dev', 'Fix slow search page', 'karan', 'neha', 'completed', 'high', -4, 'Bug Fix', 12, 5, 'Answer time went from 4 seconds to under one.'],
      ['dev', 'Update payment library', 'karan', 'ravi', 'completed', 'medium', -2, 'Development', 10, 3],
      ['dev', 'Test checkout on tablets', 'karan', 'zoya', 'completed', 'medium', 0, 'Testing', 8, 1],
      ['dev', 'Login page layout broken on small phones', 'maya', 'ravi', 'new', 'urgent', 1, 'Bug Fix', 0.2],
      ['dev', 'Plan next quarter', 'maya', 'karan', 'accepted', 'medium', 5, 'Management', 3],
      ['dev', 'Move old reports to the archive', 'karan', 'neha', 'failed', 'low', -3, 'Other', 11, 4, 'The old server was already switched off, so the files are gone.'],
      ['dev', 'Automatic tests for invoices', 'karan', 'zoya', 'active', 'medium', 4, 'Testing', 4],
      ['release', 'Write release notes', 'karan', 'ravi', 'new', 'medium', 2, 'Documentation', 1],
      ['release', 'Final test of version 2.4', 'karan', 'zoya', 'accepted', 'high', 2, 'Testing', 2],
      ['release', 'Release version 2.3', 'karan', 'zoya', 'completed', 'high', -10, 'Testing', 14, 11],
      ['hr', 'Interview two backend candidates', 'leena', 'imran', 'active', 'high', 2, 'Management', 5],
      ['hr', 'Update holiday policy', 'asha', 'leena', 'completed', 'medium', -5, 'Documentation', 13, 7],
      ['hr', 'Prepare onboarding pack', 'leena', 'imran', 'completed', 'low', 1, 'Documentation', 9, 1],
      [null, 'Monthly report for the board', 'asha', 'maya', 'new', 'high', 4, 'Management', 0.5],
    ],
    chat: [
      ['app', 'maya', 'Good progress this week. The customer sees the first version on Friday.', 3],
      ['app', 'ravi', 'The onboarding screens will be ready by then.', 2.9, 'Good progress this week. The customer sees the first version on Friday.'],
      ['app', 'tara', 'I put the new colours in the design file.', 1],
      ['dev', 'karan', 'Please update your tasks before our 10 o\'clock meeting.', 1.2],
      ['dev', 'zoya', 'Checkout works on all tablets now.', 1],
      ['dev', 'maya', 'Ravi, the login problem is urgent. Can you look at it first?', 0.05],
      ['release', 'karan', 'We release on Thursday. Is the final test planned?', 0.3],
      ['release', 'zoya', 'Yes, I start on Wednesday morning.', 0.03, 'We release on Thursday. Is the final test planned?'],
      ['hr', 'leena', 'Both candidates confirmed for Tuesday.', 0.5],
    ],
    private: [
      ['maya', 'ravi', 'Do you need help with the onboarding screens?', 0.4],
      ['ravi', 'maya', 'No, I am fine. Thank you!', 0.35],
      ['neha', 'ravi', 'The new API is online, you can connect the app.', 0.04],
      ['asha', 'maya', 'Can you send me the numbers for the monthly report?', 0.03],
    ],
  },
  {
    slug: 'demo-bright-foods',
    name: 'Bright Foods',
    people: {
      omar: ['Omar Farouk', 'Administrator', 'company_admin'],
      sofia: ['Sofia Rossi', 'Operations Manager'],
      leo: ['Leo Martin', 'Store Planner'],
      nina: ['Nina Weber', 'Buyer'],
    },
    teams: {
      ops: ['department', 'Operations', 'Stores, buying and delivery.', { sofia: 'manager', leo: 'member', nina: 'member' }],
      store: ['project', 'City Store Opening', 'Open the new store in the city centre.', { sofia: 'manager', leo: 'team_lead', nina: 'member' }],
    },
    tasks: [
      ['store', 'Choose shelf supplier', 'leo', 'nina', 'completed', 'high', -2, 'Management', 9, 2, 'Offer signed. Delivery is next week.'],
      ['store', 'Draw the floor plan', 'sofia', 'leo', 'active', 'high', 3, 'Design', 5],
      ['store', 'Order opening stock', 'leo', 'nina', 'new', 'medium', 8, 'Other', 1],
      ['ops', 'Check delivery costs', 'sofia', 'nina', 'completed', 'medium', -6, 'Management', 12, 6],
      ['ops', 'Plan summer staff', 'sofia', 'leo', 'accepted', 'low', 12, 'Management', 2],
    ],
    chat: [
      ['store', 'sofia', 'The city approved our opening date.', 2],
      ['store', 'nina', 'Great news! I will order the stock.', 1.9, 'The city approved our opening date.'],
    ],
    private: [['sofia', 'leo', 'Can I see the floor plan tomorrow?', 0.1]],
  },
]

// Insert many rows with one query, because every query to a cloud database takes time.
async function insert(db, table, rows) {
  const columns = Object.keys(rows[0]).join(', ')
  await db.query(
    `INSERT INTO ${table} (${columns})
     SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`,
    [JSON.stringify(rows)]
  )
}

const STEPS = { new: [], accepted: ['accepted'], active: ['accepted', 'active'], completed: ['accepted', 'active', 'completed'], failed: ['accepted', 'active', 'failed'] }

async function addCompany(db, company, passwordHash) {
  const companyId = randomUUID()
  const user = Object.fromEntries(Object.keys(company.people).map((key) => [key, randomUUID()]))
  const team = Object.fromEntries(Object.keys(company.teams).map((key) => [key, randomUUID()]))
  const fullName = (key) => company.people[key][0]
  const domain = company.slug.replace('demo-', '')
  const admin = Object.keys(company.people)[0]

  await insert(db, 'companies', [{ id: companyId, name: company.name, slug: company.slug, status: 'active', created_at: daysAgo(30), updated_at: daysAgo(30) }])
  await insert(db, 'subscriptions', [{ id: randomUUID(), company_id: companyId, plan_name: 'Free Trial', status: 'trial', start_date: dateIn(0), end_date: dateIn(14), created_at: new Date() }])

  const accounts = Object.entries(company.people).map(([key, [name, position, role = 'employee']]) => ({
    id: user[key], company_id: companyId, name, position, role, email: `${key}@${domain}.example`,
    password_hash: passwordHash, is_active: true, must_change_password: false, token_version: 0,
    created_at: daysAgo(30), updated_at: daysAgo(30),
  }))
  await insert(db, 'users', accounts)

  await insert(db, 'teams', Object.entries(company.teams).map(([key, [kind, name, description]]) => ({
    id: team[key], company_id: companyId, kind, name, description, is_archived: false,
    created_by: user[admin], created_at: daysAgo(28), updated_at: daysAgo(28),
  })))
  await insert(db, 'team_members', Object.entries(company.teams).flatMap(([key, [, , , members]]) =>
    Object.entries(members).map(([person, role]) => ({
      team_id: team[key], user_id: user[person], company_id: companyId, role,
      joined_at: daysAgo(28), last_read_at: daysAgo(0.08), // newer messages show as unread
    }))
  ))

  const tasks = []
  const activity = []
  const notifications = []
  const messages = company.chat.map(([teamKey, from, body, days]) => ({
    company_id: companyId, sender_id: user[from], team_id: team[teamKey], recipient_id: null,
    body, task_id: null, read_at: null, created_at: daysAgo(days),
  }))

  for (const [teamKey, title, by, to, status, priority, due, category, created, finished, comment] of company.tasks) {
    const id = randomUUID()
    const steps = STEPS[status]
    const end = finished ?? created * 0.2
    tasks.push({
      id, company_id: companyId, team_id: teamKey && team[teamKey], title, category, priority, status,
      description: `Example task: ${title}. Open the history below to see each step.`,
      due_date: dateIn(due), created_by: user[by], assigned_to: user[to],
      created_at: daysAgo(created), updated_at: daysAgo(end),
      completed_at: status === 'completed' ? daysAgo(finished) : null,
    })
    const log = (person, kind, body, days) =>
      activity.push({ task_id: id, user_id: user[person], kind, body, created_at: daysAgo(days) })
    log(by, 'created', `assigned to ${fullName(to)}`, created)
    steps.forEach((step, i) => log(to, 'status', step, created - ((created - end) * (i + 1)) / steps.length))
    if (comment) log(to, 'comment', comment, end * 0.98)

    if (teamKey) {
      messages.push({
        company_id: companyId, sender_id: user[by], team_id: team[teamKey], recipient_id: null,
        body: `New task for ${fullName(to)}`, task_id: id, read_at: null, created_at: daysAgo(created),
      })
    }
    notifications.push({
      user_id: user[to], text: `${fullName(by)} assigned you: ${title}`, link: `/tasks/${id}`,
      read_at: status === 'new' ? null : daysAgo(created * 0.9), created_at: daysAgo(created),
    })
    if (finished) {
      notifications.push({
        user_id: user[by], text: `${fullName(to)} ${status === 'completed' ? 'completed' : 'could not finish'}: ${title}`,
        link: `/tasks/${id}`, read_at: finished > 2 ? daysAgo(finished - 1) : null, created_at: daysAgo(finished),
      })
    }
  }

  for (const [from, to, body, days] of company.private) {
    messages.push({
      company_id: companyId, sender_id: user[from], team_id: null, recipient_id: user[to],
      body, task_id: null, read_at: days > 0.1 ? daysAgo(days * 0.9) : null, created_at: daysAgo(days),
    })
  }

  const byTime = (a, b) => a.created_at - b.created_at
  await insert(db, 'tasks', tasks)
  await insert(db, 'task_activity', activity.sort(byTime))
  await insert(db, 'messages', messages.sort(byTime))
  await insert(db, 'notifications', notifications.sort(byTime))

  for (const [, , body, , repliesTo] of company.chat.filter((line) => line[4])) {
    await db.query(
      `UPDATE messages m SET reply_to_id = r.id FROM messages r
        WHERE m.company_id = $1 AND r.company_id = $1 AND m.team_id = r.team_id
          AND m.body = $2 AND r.body = $3`,
      [companyId, body, repliesTo]
    )
  }

  return accounts.map(({ name, email, role, position }) => ({ name, email, position, role }))
}

const slugs = COMPANIES.map((company) => company.slug)

async function add() {
  const password = newPassword(process.env.DEMO_PASSWORD || randomBytes(12).toString('base64url'))
  const passwordHash = await hashPassword(password)

  const accounts = await transaction(async (db) => {
    const { rowCount } = await db.query('SELECT 1 FROM companies WHERE slug = ANY($1)', [slugs])
    if (rowCount) throw new Error('The demo data already exists. Run "npm run demo:remove" first.')
    const result = []
    for (const company of COMPANIES) result.push(...(await addCompany(db, company, passwordHash)))
    return result
  })

  console.table(accounts)
  console.log(`Password for all demo accounts: ${password}`)
  console.log('Remove the demo data before real customers use the app: npm run demo:remove')
}

async function removeAll() {
  const count = await transaction(async (db) => {
    const { rows } = await db.query('SELECT id FROM companies WHERE slug = ANY($1)', [slugs])
    const ids = [rows.map((row) => row.id)]
    await db.query('DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE company_id = ANY($1))', ids)
    // Comments and team members disappear together with their task or team
    for (const table of ['messages', 'tasks', 'teams', 'users', 'subscriptions']) {
      await db.query(`DELETE FROM ${table} WHERE company_id = ANY($1)`, ids)
    }
    await db.query('DELETE FROM companies WHERE id = ANY($1)', ids)
    return rows.length
  })
  console.log(`Demo companies removed: ${count}`)
}

try {
  await (process.argv[2] === 'remove' ? removeAll() : add())
} catch (error) {
  console.error('Demo data:', error.message)
  process.exitCode = 1
} finally {
  await pool.end()
}
