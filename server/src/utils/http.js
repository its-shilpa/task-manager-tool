// An error with a message that is safe to show to the user.
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const badRequest = (message) => new HttpError(400, message)
export const forbidden = (message = 'You do not have permission to do this.') =>
  new HttpError(403, message)
export const notFound = (message = 'Not found.') => new HttpError(404, message)

// Last middleware in app.js: turns every error into a clean JSON answer.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  let status = error.status || 500
  let message = error.message

  if (error.code === '23505') {
    status = 409
    message = 'This name or email is already in use.'
  } else if (error.type === 'entity.parse.failed') {
    message = 'The request is not valid JSON.'
  } else if (error.type === 'entity.too.large') {
    message = 'The request is too large.'
  } else if (status >= 500 || !(error instanceof HttpError)) {
    // Never leak database or code details to the browser.
    if (status >= 500) console.error(`${req.method} ${req.path}:`, error)
    message = status >= 500 ? 'Something went wrong. Please try again.' : 'Invalid request.'
  }

  return res.status(status).json({ success: false, message })
}
