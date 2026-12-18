import { defineConfig } from 'drizzle-kit'

// Only for looking at the database (drizzle-kit studio, pull): the schema is made by sql/sqlite/*.sql, and
// src/db/schemas/schema.ts is written by hand to match it.
export default defineConfig({
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.DB_FILE!,
  },
})
