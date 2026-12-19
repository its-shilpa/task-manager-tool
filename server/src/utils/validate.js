import { badRequest } from './http.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function text(value, label, { max, required = true }) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw badRequest(`${label} must be text.`)

  const clean = value.trim()
  if (required && !clean) throw badRequest(`${label} is required.`)
  if (clean.length > max) throw badRequest(`${label} can have at most ${max} characters.`)
  return clean
}

export function uuid(value, label = 'Id') {
  if (typeof value !== 'string' || !UUID.test(value)) throw badRequest(`${label} is not valid.`)
  return value.toLowerCase()
}

export function oneOf(value, options, label) {
  if (!options.includes(value)) throw badRequest(`${label} must be one of: ${options.join(', ')}.`)
  return value
}

export function bool(value, label) {
  if (typeof value !== 'boolean') throw badRequest(`${label} must be true or false.`)
  return value
}

export function email(value) {
  const clean = text(value, 'Email', { max: 255 }).toLowerCase()
  if (!EMAIL.test(clean)) throw badRequest('Enter a valid email address.')
  return clean
}

export function date(value, label) {
  const valid =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  if (!valid) throw badRequest(`${label} must be a valid date.`)
  return value
}

// bcrypt only reads the first 72 bytes, so longer passwords are refused.
export function newPassword(value) {
  if (typeof value !== 'string' || value.length < 10) {
    throw badRequest('The password needs at least 10 characters.')
  }
  if (Buffer.byteLength(value) > 72) throw badRequest('The password is too long.')
  return value
}

// Id of a chat message, used for "load older messages" and replies.
export function messageId(value, label) {
  if (!/^\d{1,18}$/.test(String(value))) throw badRequest(`${label} is not valid.`)
  return String(value)
}
