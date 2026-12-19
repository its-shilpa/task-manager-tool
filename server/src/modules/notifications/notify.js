import { publish } from '../live/hub.js'

// Save a bell notification for some people of one company.
// Blocked users, other companies and super admins are skipped by the query.
export async function saveNotification(db, companyId, userIds, text, link) {
  await db.query(
    `INSERT INTO notifications (user_id, text, link)
     SELECT id, $3::varchar, $4::varchar FROM users
      WHERE id = ANY($1::uuid[]) AND company_id = $2 AND is_active`,
    [[...new Set(userIds)].filter(Boolean), companyId, text.slice(0, 300), link]
  )
}

// Call after the transaction is saved, so browsers load the new data.
export const pushNotification = (userIds) =>
  publish({ type: 'notification' }, { userIds: userIds.filter(Boolean) })
