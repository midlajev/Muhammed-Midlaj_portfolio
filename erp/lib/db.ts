import "server-only";
import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
  var __erpSql: postgres.Sql | undefined;
}

// One pool per process; reused across hot reloads in dev.
export const sql: postgres.Sql =
  globalThis.__erpSql ??
  postgres(process.env.DATABASE_URL!, {
    max: 10,
    onnotice: () => {},
    transform: { undefined: null },
    types: {
      // numeric and bigint come back as strings by default; amounts are fils
      // and fit in a JS number up to 90 trillion AED, quantities are small.
      bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      // `date` stays a plain YYYY-MM-DD string: no time zone shifts on business dates.
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  });

if (process.env.NODE_ENV !== "production") globalThis.__erpSql = sql;

export type Tx = postgres.TransactionSql;
