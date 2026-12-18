// error routines for server backend to use. Output to tslog/console.

import { SQLiteError } from 'bun:sqlite'
import { isNumber } from 'remeda'
import { CustomError } from 'ts-custom-error'
import { ZodError, prettifyError } from 'zod'
import { logger } from '@/lib/logger'

const unknownError = 'unknown internal error'

export type ErrorType = { code: number; message: string }

// SQLite errors (bun:sqlite): Drizzle wraps them in a DrizzleQueryError with the SQLiteError as cause, raw
// queries throw the SQLiteError itself. `code` is the name of SQLite's extended error code.

const dbError = (e: Error): SQLiteError | undefined =>
  e instanceof SQLiteError ? e : e.cause instanceof SQLiteError ? e.cause : undefined

// error code -> HTTP status and message. A CHECK is mostly a value outside an enum (bad input); a TRIGGER is
// RAISE(ABORT) of sql/sqlite/20_triggers.sql (a placeholder row). SQLite's own message, which names the
// constraint, the index or the column, is added after ours.
const DbErrors: Record<string, { code: number; message: string }> = {
  SQLITE_CONSTRAINT_UNIQUE: { code: 409, message: 'a duplicate entry was found for a unique field' },
  SQLITE_CONSTRAINT_PRIMARYKEY: { code: 409, message: 'a duplicate entry was found for a unique field' },
  SQLITE_CONSTRAINT_FOREIGNKEY: { code: 500, message: 'foreign key violation: the linked record does not exist' },
  SQLITE_CONSTRAINT_CHECK: { code: 400, message: 'a value is not allowed' },
  SQLITE_CONSTRAINT_NOTNULL: { code: 400, message: 'a required field is missing' },
  SQLITE_CONSTRAINT_DATATYPE: { code: 400, message: 'the data provided is in an invalid format' },
  SQLITE_CONSTRAINT_TRIGGER: { code: 500, message: 'the database refused the change' },
  SQLITE_BUSY: { code: 503, message: 'the database is busy' },
  SQLITE_CANTOPEN: { code: 503, message: 'the database can not be opened' },
}

function dbErrorType(err: SQLiteError): ErrorType {
  const known = err.code ? DbErrors[err.code] : undefined
  return known
    ? { code: known.code, message: `${known.message}: ${err.message}` }
    : { code: 500, message: `database error ${err.code ?? err.errno}: ${err.message}` }
}

// msg: what the caller was doing; it comes first in the message, the cause after it.
export const getError = (e: unknown, msg?: string): ErrorType => {
  let res: ErrorType = { code: 500, message: msg ?? unknownError }
  if (Error.isError(e)) {
    const dbe = dbError(e)
    if (e instanceof MyError) {
      res = { code: e.code, message: e.message }
    } else if (e instanceof ZodError) {
      res = { code: 500, message: prettifyError(e) }
    } else if (dbe) {
      res = dbErrorType(dbe)
    } else {
      res = { code: 500, message: e.message || unknownError }
    }
    if (msg && !(e instanceof MyError)) res.message = `${msg}: ${res.message}`
    logger.error('getError: ', dbe ?? e)
  } else {
    logger.error('getError: not an Error:', e)
  }
  return res
}

export class MyError extends CustomError {
  public code: number

  public constructor(error: unknown) {
    const decoded = isNumber(error) ? { code: error, message: getStatusText(error) } : getError(error)
    super(decoded.message)
    this.code = decoded.code
  }
}

export type Result<T, E extends Error = MyError> =
  | { ok: true; data: T; ts: number }
  | { ok: false; error: E; ts: number }

export const ok = <T>(data: T, ts: number = Date.now()): Result<T> => {
  return { ok: true, data, ts }
}

export type Status = Result<unknown>

export const Ok = (): Status => ({ ok: true, data: null, ts: Date.now() })

export const error = <T>(err: unknown): Result<T> => {
  return { ok: false, error: new MyError(err), ts: Date.now() }
}

export function getStatusText(code: number) {
  return (
    {
      100: 'Continue',
      101: 'Switching Protocols',
      102: 'Processing',
      200: 'OK',
      201: 'Created',
      202: 'Accepted',
      203: 'Non-authoritative Information',
      204: 'No Content',
      205: 'Reset Content',
      206: 'Partial Content',
      207: 'Multi-Status',
      208: 'Already Reported',
      226: 'IM Used',
      300: 'Multiple Choices',
      301: 'Moved Permanently',
      302: 'Found',
      303: 'See Other',
      304: 'Not Modified',
      305: 'Use Proxy',
      307: 'Temporary Redirect',
      308: 'Permanent Redirect',
      400: 'Bad Request',
      401: 'Unauthorized',
      402: 'Payment Required',
      403: 'Forbidden',
      404: 'Not Found',
      405: 'Method Not Allowed',
      406: 'Not Acceptable',
      407: 'Proxy Authentication Required',
      408: 'Request Timeout',
      409: 'Conflict',
      410: 'Gone',
      411: 'Length Required',
      412: 'Precondition Failed',
      413: 'Payload Too Large',
      414: 'Request-URI Too Long',
      415: 'Unsupported Media Type',
      416: 'Requested Range Not Satisfiable',
      417: 'Expectation Failed',
      418: "I'm a teapot",
      421: 'Misdirected Request',
      422: 'Unprocessable Entity',
      423: 'Locked',
      424: 'Failed Dependency',
      426: 'Upgrade Required',
      428: 'Precondition Required',
      429: 'Too Many Requests',
      431: 'Request Header Fields Too Large',
      444: 'Connection Closed Without Response',
      451: 'Unavailable For Legal Reasons',
      499: 'Client Closed Request',
      500: 'Internal Server Error',
      501: 'Not Implemented',
      502: 'Bad Gateway',
      503: 'Service Unavailable',
      504: 'Gateway Timeout',
      505: 'HTTP Version Not Supported',
      506: 'Variant Also Negotiates',
      507: 'Insufficient Storage',
      508: 'Loop Detected',
      510: 'Not Extended',
      511: 'Network Authentication Required',
      599: 'Network Connect Timeout Error',
    }[code] ?? 'Unknown Error'
  )
}
