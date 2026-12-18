// Op table: each page lists its operations once, as op name -> function.
//
//   GET  /htmx/auth/<page>?op=<op>              runs  ops.get[op]         returns html
//   POST /htmx/auth/<page>?op=<op>              runs  ops.post[op]        changes something
//   POST /htmx/auth/<page>?op=<op>&act=<act>    runs  ops.post[op][act]   when the op has sub-actions
//
// Every function returns an HxResult (hxOk / hxMsg / hxErr ... in htmx/lib/result.ts).
// All tables are collected in ctrl/pages.ts. They also give apiGet() / apiPost() their allowed
// names (ctrl/urls.ts), so a URL for an op that has no handler doesn't compile, and an unknown
// op in a request is rejected here.

import { hxErr } from '@/htmx/lib/result'
import type { GetProps, HxResult, PostProps } from '@/htmx/types'

export type GetHandler = (props: GetProps) => HxResult | Promise<HxResult>
export type PostHandler = (props: PostProps) => HxResult | Promise<HxResult>
export type PostActs = Record<string, PostHandler>

export interface PageOps {
  get: Record<string, GetHandler>
  post: Record<string, PostHandler | PostActs>
}

// own keys only, so that ?op=toString doesn't find something from Object.prototype

const pick = <T>(table: Record<string, T>, key: string | null) =>
  key !== null && Object.hasOwn(table, key) ? table[key] : undefined

export async function runGet(ops: PageOps, props: GetProps): Promise<HxResult> {
  const fn = pick(ops.get, props.params.get('op'))
  return fn ? fn(props) : hxErr('unknown')
}

export async function runPost(ops: PageOps, props: PostProps): Promise<HxResult> {
  const entry = pick(ops.post, props.params.get('op'))
  const fn = typeof entry === 'object' ? pick(entry, props.params.get('act')) : entry
  return fn ? fn(props) : hxErr('unknown')
}
