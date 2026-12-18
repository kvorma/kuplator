// set_admin.ts <db file>: gives the site's first admin (id 1001, 40_special.sql) the name, email and password of the
// env: ADMIN_NAME, ADMIN_EMAIL, ADMIN_PW (keep the password encrypted with dotenvx). site_db.sh runs it after
// creating a database; it can also set a new password later (with the server stopped, or restart it after: the
// server caches the users). Unset variables leave that column as it is; without ADMIN_PW nobody logs in as the admin.

import { Database } from 'bun:sqlite'

const file = process.argv[2]
if (!file) {
  console.error('usage: bun set_admin.ts <db file>')
  process.exit(1)
}
const { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PW: pw } = process.env

const db = new Database(file, { readwrite: true, create: false, strict: true })
const set: string[] = []
const values: Record<string, string> = {}
if (name) {
  set.push('name = $name')
  values.name = name.trim()
}
if (email) {
  set.push('email = $email')
  values.email = email.trim().toLowerCase() // emails are stored lowercased (db/validation.ts)
}
if (pw) {
  set.push('pw_hash = $hash')
  values.hash = await Bun.password.hash(pw) // as the app hashes (auth.hashPassword)
}
if (!set.length) {
  console.warn('set_admin: no ADMIN_NAME, ADMIN_EMAIL or ADMIN_PW in the env: the admin (id 1001) is unchanged')
  process.exit(0)
}
db.query(`UPDATE kupleros SET ${set.join(', ')} WHERE id = 1001`).run(values)
console.log(`admin (id 1001): ${Object.keys(values).join(', ')} set`)
