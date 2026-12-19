// Live updates with Server-Sent Events: the browser keeps one request open and
// the server writes to it. Only "something changed" is sent, never the content;
// the browser then reloads the data through the normal, permission-checked API.
//
// Connections are kept in memory, which is right for ONE server instance.
const connections = new Set()

export function addConnection(connection) {
  connections.add(connection)
  return () => connections.delete(connection)
}

const send = ({ res }, event) => res.write(`data: ${JSON.stringify(event)}\n\n`)

// Tell some people. With companyId, admins of that company are told as well.
export function publish(event, { userIds = [], companyId = null }) {
  const ids = new Set(userIds)
  for (const connection of connections) {
    if (ids.has(connection.userId) || (companyId && connection.adminOf === companyId)) {
      send(connection, event)
    }
  }
}

const disconnect = (matches) => {
  for (const connection of connections) if (matches(connection)) connection.res.end()
}


export const disconnectUser = (userId) => disconnect((c) => c.userId === userId)
export const disconnectCompany = (companyId) => disconnect((c) => c.companyId === companyId)
export const closeAll = () => disconnect(() => true)
