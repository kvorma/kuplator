// Comparing and sorting names (user names, tank labels) and emails, the same way everywhere.
//
// Names: Finnish collation at base strength. Case and accents are ignored ('Foo' = 'foo',
// 'é' = 'e'), but å, ä and ö are letters of their own ('ä' != 'a'). Names are stored as typed.
// The DB has unique indexes on lower(name) as a safety net: they are looser than this check,
// so they never reject a name the app accepted.
//
// Emails: stored lowercased (toString(.., 'email')), compared exactly after lowercasing.

const collator = new Intl.Collator('fi', { sensitivity: 'base' })

// for .find() / .filter(): true if the names are the same

export const sameName = (a: string, b: string) => collator.compare(a, b) === 0

// for .sort() / .toSorted()

export const byName = (a: string, b: string) => collator.compare(a, b)

export const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// case-insensitive substring search (admin search fields). No RegExp from user input.

export const contains = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase())
