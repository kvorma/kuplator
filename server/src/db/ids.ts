// Ids with a meaning of their own, the code side of sql/sqlite/40_special.sql (see the ID conventions in
// CLAUDE.md). 0 never appears in the db: in code it means "new" or "nothing selected".
//
//   1          catch-all / default owner and placeholder rows
//   2 - 9      other special rows
//   100 - 999  club assets (rental tanks)
//   1001 -     generated ids in every table

export const DBFIRST = 1001 // ids start from 1001 in every table
export const URMAS = 1 //      kupleros: the club, owner of the club assets
export const REMOVED = 1 //    registry: the '(removed)' placeholder tank
export const GUEST = 2 //      registry: the '(guest tank)' placeholder
