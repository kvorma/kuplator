// Seed and fake data for dev / demo (never prod), on a database made by the *.sql files of this folder:
//
//   bun seed.ts <db file> [--csv-only] [--fills-per-year=N]
//
// 1. The CSV files of ../seed_data/ (';' separated, '<def>' = the column's default): the e2e test users and a
//    few ship's log entries. --csv-only stops here: a small dataset. The test users get the password
//    E2E_PW of the env ('<e2e>' in the CSV) and the demo user DEMO_PW, hashed here: no password or hash is kept in
//    git. Without its variable a user can't log in with a password.
// 2. Fake data, realistic looking but not real (replaces sql/steps/95_generate_fake_data of the Postgres design,
//    tag postgres-final):
//
//   300 members   Finnish names, a few staff members, guests, pending signups and disabled accounts.
//                 Some names are long (up to 30 characters) to show how the layout copes.
//   ~370 tanks    realistic sets (tupla-12, sinkku-12, S80, ...), 0-4 per member, plus a few for the first
//                 admin (id 1001, 40_special.sql) and the demo user. Some labels are long too.
//   fills         about 2000 a year (--fills-per-year), from January 1st two years ago until yesterday, so the
//                 data stays current when it is recreated. kammio 60 %, matka 30 %, capitano 10 %. More fills in
//                 summer, on club evenings (Wed) and weekends; matka is used mostly on weekends. Each day's fills
//                 on a compressor run back to back, 15-30 min each, in pairs by the same member, so the hour
//                 counters (from 1000 h) and timestamps never overlap or run backwards.
//   maintenance   derived from the hour counters: filter about every 15 h (sometimes late), oil every 150 h,
//                 scheduled service every 1000 h, a few repairs.
//
// Tanks are filled with what they are made for (an N32 twinset gets N32 or sometimes air), to a pressure that
// fits the tank. O2 and argon tanks get no fills, as those don't come from a compressor. A few percent of the fills
// go to the '(guest tank)' and '(club tank)' placeholders. Compressor hours and each tank's fill count, pressure,
// mix and measuring time match the fills.
//
// The random numbers come from a fixed seed: the same run date gives the same data. All in one transaction.

import { Database } from 'bun:sqlite'

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
if (!file) {
  console.error('usage: bun seed.ts <db file> [--csv-only] [--fills-per-year=N]')
  process.exit(1)
}
const csvOnly = args.includes('--csv-only')
const fillsPerYear = Number(args.find((a) => a.startsWith('--fills-per-year='))?.split('=')[1] ?? 2000)

const db = new Database(file, { readwrite: true, create: false, strict: true })
db.run('PRAGMA foreign_keys = ON')

// the first admin of 40_special.sql, and the demo user below
const ADMIN = 1001
const DEMO = 2

// the password hashes, made here before the synchronous transaction below; '!' matches no password
async function hashOf(name: 'E2E_PW' | 'DEMO_PW', who: string) {
  const pw = process.env[name]
  if (pw) return Bun.password.hash(pw)
  console.warn(`${name} is not set: ${who} no password`)
  return '!'
}
const e2eHash = await hashOf('E2E_PW', 'the test users get')
const demoHash = await hashOf('DEMO_PW', 'the demo user gets')

// --- random numbers (mulberry32: small, good enough, and seedable unlike SQLite's random())

let seed = 1001
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!
const shuffle = <T>(list: T[]) =>
  list
    .map((x) => [rand(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, x]) => x)

// picks an index with probability proportional to its weight
function weighted(weights: number[]) {
  const cum: number[] = []
  let sum = 0
  for (const w of weights) cum.push((sum += w))
  return () => {
    const r = rand() * sum
    let lo = 0
    let hi = cum.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cum[mid]! > r) hi = mid
      else lo = mid + 1
    }
    return lo
  }
}

// --- time: the app stores milliseconds; local times are Finnish

const TZ = 'Europe/Helsinki'
const Day = 86_400_000
const today = Temporal.Now.plainDateISO(TZ)
const at = (date: Temporal.PlainDate, minutes = 0) =>
  date.toZonedDateTime({ timeZone: TZ }).add({ minutes }).epochMilliseconds
const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo))
const monthsFromNow = (months: number) => at(today.with({ day: 1 }).add({ months }))
const yearsAgo = (years: number) => at(today.subtract({ years }))

// --- database helpers

type Row = Record<string, string | number | boolean | null>

function insert(table: string, row: Row) {
  const cols = Object.keys(row)
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`
  const values = Object.values(row).map((v) => (typeof v === 'boolean' ? Number(v) : v))
  return (db.prepare(sql).get(...values) as { id: number }).id
}

const ids = (sql: string) => (db.query(sql).all() as { id: number }[]).map((r) => r.id)

// --- 1. CSV seed data

// RFC 4180 with ';': quoted fields may contain the separator, quotes ("") and line breaks
function parseCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const endField = () => {
    row.push(field)
    field = ''
  }
  const endRow = () => {
    endField()
    rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') field += text[i++]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ';') endField()
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endRow()
    } else field += c
  }
  if (field || row.length) endRow()
  return rows.filter((r) => r.some((f) => f !== ''))
}

// '<def>': left out, so the column gets its default. Times are Finnish local times without a zone.
function csvValue(column: string, value: string) {
  if (value === '') return null
  if (value === '<e2e>') return e2eHash
  if (value === 'TRUE' || value === 'FALSE') return value === 'TRUE'
  if (column === 'date' || column.endsWith('_at'))
    return Temporal.PlainDateTime.from(value).toZonedDateTime(TZ).epochMilliseconds
  return /^-?\d+$/.test(value) ? Number(value) : value
}

function loadCsv(table: string, text: string) {
  const [header, ...rows] = parseCsv(text)
  for (const r of rows) {
    const row: Row = {}
    header!.forEach((col, i) => {
      if (r[i] !== '<def>') row[col] = csvValue(col, r[i] ?? '')
    })
    insert(table, row)
  }
  return rows.length
}

// --- 2. fake data

// Demo user: read-only in the app, for showing it without an account. It has its own password
// (DEMO_PW), as that may be given to visitors.
function demoUser() {
  insert('kupleros', {
    id: DEMO,
    name: 'Veijo Demo',
    email: 'demo@kupla.org',
    activated: true,
    disabled: false,
    deleted: false,
    role: 'demo',
    pw_hash: demoHash,
  })
}

// 300 distinct first + last name pairs, numbered in random order (n), and n decides the kind:
//   1-6 staff, 7-15 guests, 16-23 signed up but not activated, 24-29 disabled, the rest ordinary members.
// The double names give some long ones; a pair longer than 30 characters is left out. One name of exactly
// 30 characters is always in, as a staff member.
function members() {
  const first = [
    'Aino',
    'Antti',
    'Eero',
    'Elina',
    'Emma',
    'Hanna',
    'Heikki',
    'Henri',
    'Iida',
    'Ilkka',
    'Janne',
    'Jari',
    'Johanna',
    'Juha',
    'Jukka',
    'Kaisa',
    'Kari',
    'Katja',
    'Lauri',
    'Leena',
    'Liisa',
    'Maria',
    'Markku',
    'Matti',
    'Mika',
    'Mikko',
    'Minna',
    'Niko',
    'Olli',
    'Outi',
    'Paula',
    'Pekka',
    'Petri',
    'Riikka',
    'Sami',
    'Sanna',
    'Satu',
    'Tapio',
    'Teemu',
    'Tiina',
    'Timo',
    'Tuomas',
    'Tuula',
    'Urmas',
    'Veera',
    'Ville',
    'Anna-Liisa',
    'Juha-Pekka',
    'Marja-Leena',
    'Veli-Matti',
  ]
  const last = [
    'Aaltonen',
    'Ahonen',
    'Anttila',
    'Hakala',
    'Heikkinen',
    'Heinonen',
    'Hiltunen',
    'Hirvonen',
    'Hämäläinen',
    'Jokinen',
    'Järvinen',
    'Kallio',
    'Karjalainen',
    'Kinnunen',
    'Koivisto',
    'Korhonen',
    'Koskinen',
    'Laine',
    'Laitinen',
    'Lehtinen',
    'Lehtonen',
    'Leinonen',
    'Mattila',
    'Mustonen',
    'Mäkelä',
    'Mäkinen',
    'Niemi',
    'Nieminen',
    'Ojala',
    'Pitkänen',
    'Rantanen',
    'Räsänen',
    'Saarinen',
    'Salminen',
    'Salonen',
    'Savolainen',
    'Turunen',
    'Tuominen',
    'Virtanen',
    'Väisänen',
    'Sydänmaanlakka-Hovi',
    'Lahdenperä-Niskanen',
    'Kyllönen-Hämäläinen',
    'Vähä-Koskela',
    'Mäki-Kullas',
  ]
  const longest = 'Anna-Liisa Lahdenperä-Niskanen'
  const names = shuffle(first.flatMap((f) => last.map((l) => `${f} ${l}`)).filter((n) => n.length <= 30))
  const chosen = [longest, ...names.filter((n) => n !== longest)].slice(0, 300)
  const ascii = (s: string) => s.replace(/[äå]/g, 'a').replace(/ö/g, 'o').replace(/[ÄÅ]/g, 'A').replace(/Ö/g, 'O')

  chosen.forEach((name, i) => {
    const n = i + 1
    const pending = n >= 16 && n <= 23
    // the pending signups are recent
    const joined = pending ? between(Date.now() - 20 * Day, Date.now()) : between(yearsAgo(12), yearsAgo(2))
    insert('kupleros', {
      name,
      email: ascii(name.replace(' ', '.')).toLowerCase() + '@kup.lero',
      activated: !pending,
      disabled: n >= 24 && n <= 29,
      deleted: false,
      role: n <= 6 ? 'staff' : n <= 15 ? 'guest' : 'kuplero',
      pw_hash: 'salasana',
      created_at: joined,
      updated_at: joined,
    })
  })
}

interface Tank {
  id: number
  owner_id: number
  label: string
  meta: string | null
  location: string
  inspection_due: number
  type: string
  volume: number
  pressure_rated: number
  pressure_filled: number | null
  gasmix: string | null
  measured_at: number | null
  fill_count: number
  deleted: boolean
  created_at: number
  updated_at: number
}

// Tanks: every activated fake member gets 0-4 tanks of a random type (by weight). A second tank with the same
// label gets ' #2' etc, as labels are unique per owner. O2 and argon tanks never get a fill below, so they get
// their current contents here. Ids are given here, so the fills can refer to tanks not yet inserted.
function tanks(): Tank[] {
  // label, gas, volume, rated pressure, weight
  const types: [string, string, number, number, number][] = [
    ['tupla-12', 'Air', 24, 232, 10],
    ['tupla-12', 'N32', 24, 232, 12],
    ['tupla-12', 'TMX', 24, 232, 8],
    ['tupla-8.5', 'N32', 17, 232, 5],
    ['tupla-7', 'Air', 14, 300, 4],
    ['kupleron-tupla-10', 'TMX', 20, 300, 3],
    ['sinkku-10', 'Air', 10, 200, 6],
    ['sinkku-12', 'Air', 12, 232, 10],
    ['sinkku-12', 'N32', 12, 232, 8],
    ['sinkku-15', 'Air', 15, 232, 6],
    ['sinkku-15', 'N32', 15, 232, 4],
    ['stage-7', 'N50', 7, 200, 8],
    ['S80', 'N50', 11, 207, 6],
    ['S80', 'N32', 11, 207, 3],
    ['happi-7', 'O2', 7, 200, 5],
    ['S40', 'O2', 6, 207, 5],
    ['argon', 'Ar', 2, 200, 4],
    // long labels (27 characters at most: a second one gets ' #2')
    ['tupla-12-keltainen-teippi', 'N32', 24, 232, 3],
    ['sinkku-15-lainassa-seuralle', 'Air', 15, 232, 3],
    ['stage-7-deko-vain-50-happea', 'N50', 7, 200, 2],
  ]
  const pickType = weighted(types.map((t) => t[4]))
  const metas = [
    null,
    null,
    null,
    null,
    'pitäisi pestä',
    'uusi venttiili',
    'lainassa Pekalla',
    'reissupullo',
    'happipuhdas',
    'DIN + INT adapteri',
    'maalattava ensi talvena',
    'jalka hukassa',
  ]
  const locations = [
    'kammio',
    'kammio',
    'kammio',
    'kammio',
    'kammio',
    'kotona',
    'kotona',
    'kotona',
    'varastolla',
    'muualla',
  ]

  let next = (db.query("SELECT seq FROM sqlite_sequence WHERE name = 'registry'").get() as { seq: number }).seq + 1
  const list: Tank[] = []
  const tank = (t: Omit<Tank, 'id' | 'fill_count' | 'updated_at'>) =>
    list.push({ ...t, id: next++, fill_count: 0, updated_at: t.created_at })

  for (const owner of ids("SELECT id FROM kupleros WHERE activated AND email LIKE '%@kup.lero' ORDER BY id")) {
    const labels = new Map<string, number>()
    for (let i = pick([0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4]); i > 0; i--) {
      const [label, type, volume, rated] = types[pickType()]!
      const dup = (labels.get(label) ?? 0) + 1
      labels.set(label, dup)
      const bought = between(yearsAgo(10), yearsAgo(2))
      const kept = type === 'O2' || type === 'Ar'
      tank({
        owner_id: owner,
        label: dup > 1 ? `${label} #${dup}` : label,
        meta: pick(metas),
        location: pick(locations),
        inspection_due: monthsFromNow(int(-5, 60)), // from 5 months overdue to 5 years ahead
        type,
        volume,
        pressure_rated: rated,
        pressure_filled: kept ? int(8, 20) * 10 : null,
        gasmix: kept ? type : null,
        measured_at: kept ? between(bought, Date.now()) : null,
        deleted: rand() < 0.03,
        created_at: bought,
      })
    }
  }

  // the first admin's and the demo user's own sets
  const sets: [string, string, string, number, string, number, number, number | null][] = [
    // label, meta, location, due in months, gas, volume, rated, pressure (argon only)
    ['12-kesävesipulaukseen', 'sinkku, kesävedet', 'kammio', 17, 'Air', 12, 232, null],
    ['S80', 'deko 21 m', 'kammio', 3, 'N50', 11, 207, null],
    ['S40', 'deko 6 m', 'kammio', 3, 'O2', 6, 200, null],
    ['D7', '2 x 7, 300 bar', 'kotona', -1, 'Air', 14, 300, null],
    ['D12', '2 x 12, Trimix setti', 'kammio', 35, 'TMX', 24, 232, null],
    ['Ar', 'pukukaasu', 'varastolla', 33, 'Ar', 2, 200, 140],
  ]
  for (const id of [DEMO, ADMIN]) {
    // the order the earlier query by name gave: same random numbers
    const prefix = id === ADMIN ? 'admin' : 'demo'
    for (const [label, meta, location, due, type, volume, rated, filled] of sets) {
      tank({
        owner_id: id,
        label: `${prefix}-${prefix === 'demo' && label.startsWith('12-') ? '12-altaat' : label}`,
        meta,
        location,
        inspection_due: monthsFromNow(due),
        type,
        volume,
        pressure_rated: rated,
        pressure_filled: filled,
        gasmix: filled ? type : null,
        measured_at: filled ? Date.now() - 90 * Day : null,
        deleted: false,
        created_at: yearsAgo(5),
      })
    }
  }
  return list
}

interface Fill {
  compressor_id: number
  compressor_hours: number
  user_id: number
  tank_id: number
  pressure: number
  gas: string
  gasmix: string | null
  notes: string | null
  started_at: number
  ended_at: number
}

function fills(tankList: Tank[], start: Temporal.PlainDate, end: Temporal.PlainDate): Fill[] {
  const activated = new Set(ids('SELECT id FROM kupleros WHERE activated'))

  // the tanks each member can fill, in random order
  const owned = new Map<number, Tank[]>()
  for (const t of shuffle(tankList.filter((t) => t.type !== 'O2' && t.type !== 'Ar' && activated.has(t.owner_id))))
    owned.set(t.owner_id, [...(owned.get(t.owner_id) ?? []), t])

  // A few members fill a lot and most only now and then: the weight is 1 / rank^0.7
  const fillers = shuffle([...owned.keys()])
  const rank = (id: number, i: number) => ({ [ADMIN]: 3, [DEMO]: 12 })[id] ?? i + 1
  const pickFiller = weighted(fillers.map((id, i) => rank(id, i) ** -0.7))

  // compressors: share of fills in tenths, and the weight of each weekday (Mon..Sun)
  const compressorIds = new Map(
    (db.query('SELECT id, label FROM compressors').all() as { id: number; label: string }[]).map((c) => [c.label, c.id])
  )
  const club = [0.6, 0.8, 1.8, 1.0, 0.7, 1.3, 0.8]
  const comps = [
    { id: compressorIds.get('kammio')!, tenths: 6, dow: club },
    { id: compressorIds.get('matka')!, tenths: 3, dow: [0.2, 0.2, 0.3, 0.4, 1.2, 2.5, 2.2] },
    { id: compressorIds.get('capitano')!, tenths: 1, dow: club },
  ]
  const month = [0.4, 0.4, 0.6, 0.9, 1.4, 1.6, 1.5, 1.6, 1.3, 1.0, 0.7, 0.4]

  const days: Temporal.PlainDate[] = []
  for (let d = start; Temporal.PlainDate.compare(d, end) <= 0; d = d.add({ days: 1 })) days.push(d)

  // fills per compressor and day, each with its duration and the pause after it (seconds)
  const total = Math.round((fillsPerYear * days.length) / 365.25)
  const byDay = new Map<string, { comp: number; day: Temporal.PlainDate; dur: number; gap: number }[]>()
  for (const c of comps) {
    const pickDay = weighted(days.map((d) => month[d.month - 1]! * c.dow[d.dayOfWeek - 1]!))
    for (let i = Math.round((total * c.tenths) / 10); i > 0; i--) {
      const day = days[pickDay()]!
      const key = `${c.id} ${day}`
      byDay.set(key, [...(byDay.get(key) ?? []), { comp: c.id, day, dur: int(900, 1800), gap: int(30, 300) }])
    }
  }

  const notes = [
    'kaikki ok',
    'Filsu vetää viimeisiään',
    'täyttöventtiili vuotaa',
    'letkun o-rengas vaihdettu',
    'kompura sammui kerran lämpösuojaan',
    'lauhdevedet tyhjennetty',
    'täyttö jäi vajaaksi, kiire',
    'venttiili jäykkä',
    'jäähdytysaltaan vesi vaihdettu',
    'täytetty kahdessa erässä',
    'paineet tasattu pankista ensin',
    'öljyä lisätty',
  ]
  const list: Fill[] = []

  // One filling session per compressor and day: in the morning on weekends, otherwise after work. Two
  // consecutive fills are one visit by one member; shift varies which of the member's tanks come first.
  for (const session of byDay.values()) {
    const { day } = session[0]!
    let t = at(day, (day.dayOfWeek >= 6 ? 9 * 60 : 16 * 60 + 30) + int(0, 120))
    let member = 0
    let shift = 0
    session.forEach((f, j) => {
      if (j % 2 === 0) {
        member = fillers[pickFiller()]!
        shift = int(0, 5)
      }
      const own = owned.get(member)!
      const tank = own[(j + shift) % own.length]!
      const r = rand()
      // 3 % of fills go to a guest's tank and 5 % to a club tank
      const tankId = r < 0.03 ? 2 : r < 0.08 ? 3 : tank.id
      const rated = tankId < 1000 ? 200 : tank.pressure_rated
      const g = rand()
      // a tank gets what it is made for; an N32 or TMX tank a leaner gas now and then
      const gas =
        tankId < 1000
          ? 'Air'
          : tank.type === 'N32' && g < 0.15
            ? 'Air'
            : tank.type === 'TMX' && g < 0.1
              ? 'Air'
              : tank.type === 'TMX' && g < 0.3
                ? 'N32'
                : tank.type
      const mix = rand()
      list.push({
        compressor_id: f.comp,
        compressor_hours: 0, // below, once the fills are in time order
        user_id: member,
        tank_id: tankId,
        pressure: Math.round((rated * (0.88 + rand() * 0.12)) / 5) * 5,
        gas,
        gasmix:
          gas === 'N32'
            ? `N${30 + Math.floor(mix * 4)}`
            : gas === 'N50'
              ? `N${48 + Math.floor(mix * 4)}`
              : gas === 'TMX'
                ? ['T21/35', 'T18/45', 'T15/55', 'T12/65', 'T10/70'][Math.floor(mix * 5)]!
                : null,
        notes: rand() < 0.12 ? pick(notes) : null,
        started_at: t,
        ended_at: t + f.dur * 1000,
      })
      t += (f.dur + f.gap) * 1000
    })
  }

  // in time order, so that the ids run with time; the hour counters run from 1000 h
  list.sort((a, b) => a.started_at - b.started_at)
  const seconds = new Map<number, number>()
  for (const f of list) {
    const s = (seconds.get(f.compressor_id) ?? 0) + (f.ended_at - f.started_at) / 1000
    seconds.set(f.compressor_id, s)
    f.compressor_hours = Math.floor(1000 + s / 3600)
  }
  return list
}

// Tanks: number of fills, and the contents as measured right after the latest fill. updated_at follows
// measured_at, so the tank list is in a sensible order.
function tankState(tankList: Tank[], fillList: Fill[]) {
  const byId = new Map(tankList.map((t) => [t.id, t]))
  for (const f of fillList) {
    const t = byId.get(f.tank_id)
    if (!t) continue // a placeholder tank
    t.fill_count++
    t.pressure_filled = f.pressure
    t.gasmix = f.gasmix ?? 'Air'
    t.measured_at = t.updated_at = f.ended_at + 5 * 60_000
  }
}

// Maintenance: walk through each compressor's fills and add a record when the hour counter passes the next filter
// change / oil change / service. The work is done by staff members and admins.
function maintenance(fillList: Fill[], start: number) {
  const crew = ids(
    "SELECT id FROM kupleros WHERE role IN ('staff', 'admin') AND activated AND NOT disabled AND id > 1000"
  )
  const filterNotes = [
    'ok',
    'vanha suodatin ok',
    'uusi filsu',
    'suodatin oli jo aika märkä',
    'vaihdettu, lauhdevedet tyhjennetty',
    'viimeinen patruuna hyllystä, tilatkaa lisää',
    null,
    null,
  ]
  const oilNotes = ['kaikki ok', 'öljy vaihdettu, vanha oli tummaa', 'vaihdettu lohkoon ja moottoriin', null]
  const repairNotes = [
    'täyttöletku vaihdettu',
    'varoventtiili vuoti, vaihdettu',
    'kiilahihna vaihdettu',
    '3. vaiheen venttiilit puhdistettu',
    'painemittari vaihdettu',
  ]
  const work = (
    compressor: number,
    type: string,
    hours: number,
    interval: number,
    notes: string | null,
    time: number
  ) =>
    insert('maintenance', {
      compressor_id: compressor,
      kuplero_id: pick(crew),
      type,
      hours,
      interval,
      notes,
      created_at: time,
      updated_at: time,
    })
  const service = (compressor: number, hours: number, time: number) => {
    work(compressor, 'service', hours, 1000, 'Huolto-ohjelman mukainen 1000 h huolto', time)
    work(compressor, 'oil', hours, 150, 'vaihdettu huollon yhteydessä', time)
    work(compressor, 'filter', hours, 15, 'vaihdettu huollon yhteydessä', time)
  }

  for (const compressor of new Set(fillList.map((f) => f.compressor_id))) {
    // everything was done at 1000 h, just before the timeline starts
    service(compressor, 1000, start - 14 * Day)
    let nextFilter = 1015
    let nextOil = 1150
    let nextService = 2000
    let late = 0

    for (const f of fillList.filter((f) => f.compressor_id === compressor)) {
      const hours = f.compressor_hours
      const time = f.ended_at + 10 * 60_000
      // the scheduled service includes an oil and a filter change
      if (hours >= nextService) {
        service(compressor, hours, time)
        nextService = hours + 1000
        nextOil = hours + 150
        nextFilter = hours + 15
        late = 0
      }
      if (hours >= nextOil) {
        work(compressor, 'oil', hours, 150, pick(oilNotes), time)
        nextOil = hours + 150
      }
      // one filter change in five is 1-4 hours late
      if (hours >= nextFilter + late) {
        const over = hours - nextFilter
        work(compressor, 'filter', hours, 15, over >= 2 ? `Vaihto ${over} tuntia myöhässä` : pick(filterNotes), time)
        nextFilter = hours + 15
        late = rand() < 0.2 ? int(1, 4) : 0
      }
      // something breaks about once in 1500 fills
      if (rand() < 1 / 1500) work(compressor, 'repair', hours, 0, pick(repairNotes), time)
    }
  }
}

// --- run

// read first: the transaction below is synchronous
const csv = await Promise.all(
  ['kupleros', 'logbook'].map(async (table) => ({
    table,
    text: await Bun.file(new URL(`../seed_data/${table}-Table 1.csv`, import.meta.url)).text(),
  }))
)

db.transaction(() => {
  for (const { table, text } of csv) console.log(`${table}: ${loadCsv(table, text)} rows from CSV`)
  if (csvOnly) return

  const start = today.subtract({ years: 2 }).with({ month: 1, day: 1 })
  const end = today.subtract({ days: 1 })
  demoUser()
  members()
  const tankList = tanks()
  const fillList = fills(tankList, start, end)
  tankState(tankList, fillList)
  for (const t of tankList) insert('registry', { ...t })
  for (const f of fillList) insert('fills', { ...f })
  db.run(
    'UPDATE compressors SET hours = m.hours FROM (SELECT compressor_id, max(compressor_hours) AS hours FROM fills GROUP BY compressor_id) m WHERE compressors.id = m.compressor_id'
  )
  maintenance(fillList, at(start))
})()

// --- summary, to see at a glance that the numbers came out as intended

console.table(
  db
    .query(
      `SELECT c.label AS compressor, c.hours,
              (SELECT count(*) FROM fills f WHERE f.compressor_id = c.id) AS fills,
              (SELECT count(*) FROM maintenance m WHERE m.compressor_id = c.id AND m.type = 'filter') AS filters,
              (SELECT count(*) FROM maintenance m WHERE m.compressor_id = c.id AND m.type = 'oil') AS oils,
              (SELECT count(*) FROM maintenance m WHERE m.compressor_id = c.id AND m.type = 'service') AS services
       FROM compressors c ORDER BY c.id`
    )
    .all()
)
console.table(
  db
    .query(
      `SELECT (SELECT count(*) FROM kupleros) AS members, (SELECT max(length(name)) FROM kupleros) AS longest_name,
              (SELECT count(*) FROM registry) AS tanks, (SELECT max(length(label)) FROM registry) AS longest_label,
              (SELECT count(*) FROM fills) AS fills, (SELECT count(*) FROM maintenance) AS maintenance`
    )
    .all()
)
