# TaskFlow

One platform for many companies: people, departments, projects, tasks and chat.

React 19 + Vite + Tailwind in the browser, Express 5 + PostgreSQL on the server.

## Who can do what

| Person | Where the role is set | Can do |
| --- | --- | --- |
| Super admin | account | Create, open and suspend companies. Full access inside every company, except private chats. |
| Company admin | account | Everything in their own company: accounts, teams, managers, tasks. Cannot read other people's private chats. |
| Manager | per team | In their teams: choose team leaders, add and remove people, assign tasks, see progress, reopen tasks. Can open new work groups. |
| Team leader | per team | In their teams: add and remove members, assign tasks (not to the manager), see progress, reopen tasks. |
| Employee | account | Own tasks, tasks and chat of their teams, private chat with everyone in the company. |

A **team** is a department, a project or a group. Manager and team leader are roles
*inside a team*, so one person can lead one project and be a member of another.

Managers and team leaders can add people from any team they lead. Admins can add everyone.

## Task flow

```
new -> accepted -> in progress -> completed
                              \-> failed (needs a reason)
```

- Only the assigned person moves a task forward.
- Admins, managers and team leaders can edit, reassign and reopen. Reassigning starts the task again as `new`.
- A task in a team is announced in the team chat, where everybody can reply.

## Run it on your computer

You need Node 22 and a PostgreSQL database (Neon works).

```bash
npm install
npm install --prefix server
```

Copy `server/.env.example` to `server/.env` and fill it in. Then, inside `server/`:

```bash
npm run migrate   # creates or updates the tables
npm run seed      # first super admin and a demo company
npm run dev       # API on http://localhost:5000
```

In a second terminal, in the project root:

```bash
npm run dev       # app on http://localhost:5173
```

## Demo data

Two example companies (Nova Labs and Bright Foods) with people, teams, tasks and chats.
Inside `server/`:

```bash
npm run demo          # adds them and prints the accounts and their password
npm run demo:remove   # deletes both companies and everything inside them
```

The password is random. Set `DEMO_PASSWORD` in `server/.env` to choose it yourself.
Remove the demo data before real customers use the app. Anything you add inside a
demo company is deleted with it.

A tour that shows the whole flow (log in with a different browser for each person):

1. `asha@nova-labs.example`, company admin: the whole company, all teams and people.
2. `maya@nova-labs.example`, manager: assign a task to Ravi in Development.
3. `ravi@nova-labs.example`, employee: the task appears at once. Accept, start, finish it on the board.
4. `neha@nova-labs.example`: team leader in Customer App, but a normal member in Development.
5. Your super admin: open Nova Labs or Bright Foods from the company list.

## Test

```bash
cd server
npm test
```

This starts a temporary PostgreSQL on your computer. It never touches the database in `.env`.

## Deploy on Render (free, no domain needed)

React and the API run as **one** web service. This matters: the login cookie only works
safely when both have the same address.

1. Push the project to GitHub.
2. On Render choose **New > Blueprint** and select the repository. Render reads `render.yaml`.
3. Enter `DATABASE_URL` (the Neon connection string). `JWT_SECRET` is created for you.
4. Open the `https://...onrender.com` address.

Migrations run at every start. The seed does not. If the database has no super admin yet,
run `npm run seed` on your computer with the same `DATABASE_URL`.

Good to know:

- A free service sleeps after some time without visitors. The next visit can take up to a minute.
- Live updates are kept in the memory of one server. Running several instances would need Redis or similar.
- There is no email sending. The admin gets a temporary password on screen and passes it on.

## Folder guide

```
render.yaml                  Render settings
server/
  migrations/                database tables, applied in order, never edit an applied file
  tests/                     API tests with a temporary database
  src/
    app.js                   all routes, security headers, serves the React build
    middleware/              login check, company separation, role checks
    modules/
      auth/                  login, session cookie, passwords
      companies/             super admin: companies
      users/                 admin: accounts
      teams/                 departments, projects, groups and their members
      tasks/                 tasks, status changes, comments, history
      chat/                  team chat and private chat
      notifications/         bell
      dashboard/             numbers for each role
      live/                  live updates (Server-Sent Events)
src/
  App.jsx                    all pages and who may open them
  lib/api.js                 the only place that calls the server
  context/                   AuthProvider (login), LiveProvider (live updates), theme, toasts
  hooks/                     useApi (load data), useAction (change data)
  pages/                     one file per page
  components/                layout and reusable parts
```

## Security

- Passwords are hashed with bcrypt. Temporary passwords must be changed at the first login.
- The login token is an httpOnly, Secure, SameSite cookie. JavaScript cannot read it.
- Every request loads the current user from the database, so blocking somebody works at once.
- Every query is limited to one company, and foreign keys stop records of two companies from being linked.
- Hiding a button in React is not protection. Every rule is checked on the server.
