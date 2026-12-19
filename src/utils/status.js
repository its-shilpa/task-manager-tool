// Names and colours for everything that has a fixed list of values.
// The rules (who may change what) live on the server, in tasks.service.js.

export const STATUS_ORDER = ['new', 'accepted', 'active', 'completed', 'failed']

export const STATUS_META = {
  new: {
    color: 'var(--s-new)',
    label: 'New',
    icon: 'inbox',
    badge: 'bg-blue-500/12 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
  },
  accepted: {
    color: 'var(--s-accepted)',
    label: 'Accepted',
    icon: 'clipboard',
    badge: 'bg-fuchsia-500/12 text-fuchsia-700 dark:bg-fuchsia-400/15 dark:text-fuchsia-300',
  },
  active: {
    color: 'var(--s-active)',
    label: 'In progress',
    icon: 'play',
    badge: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  completed: {
    color: 'var(--s-completed)',
    label: 'Completed',
    icon: 'check',
    badge: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  },
  failed: {
    color: 'var(--s-failed)',
    label: 'Failed',
    icon: 'alert',
    badge: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  },
}

export const PRIORITIES = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' }

export const CATEGORIES = [
  'Design', 'Development', 'Bug Fix', 'Testing', 'Documentation', 'Management', 'Other',
]

export const TEAM_KINDS = {
  department: { label: 'Department', plural: 'Departments', icon: 'building' },
  project: { label: 'Project', plural: 'Projects', icon: 'layers' },
  group: { label: 'Group', plural: 'Groups', icon: 'users' },
}

export const TEAM_ROLES = { manager: 'Manager', team_lead: 'Team leader', member: 'Member' }

export const isLead = (teamRole) => teamRole === 'manager' || teamRole === 'team_lead'

// What to call a person: "Manager" and "Team leader" come from their teams.
export function roleLabel(user) {
  if (user.role === 'super_admin') return 'Super admin'
  if (user.role === 'company_admin') return 'Company admin'
  return TEAM_ROLES[user.leadRole] || 'Employee'
}
