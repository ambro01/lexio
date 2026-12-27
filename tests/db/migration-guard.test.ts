// Structural guard (test plan risk #4): no migration may declare or alter a function to `security definer`. Every RPC
// runs as the caller so RLS applies inside it; that is what keeps one user's ids useless to another
// (context/archive/2026-12-26-testing-ownership-by-id/research.md). A definer function would bypass RLS and make the two-user
// ownership suite irrelevant for it. Static scan of the migration files: needs no database, so it does not import
// ./support (which requires SUPABASE_URL / SUPABASE_KEY).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));

/**
 * SQL with block and line comments removed, so prose such as "-- not security definer" cannot trip the scan. One
 * left-to-right pass: a block-comment opener inside a line comment must not hide the code after it.
 */
function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\/|--.*$/gm, "");
}

const migrations = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => ({ name, sql: stripComments(readFileSync(MIGRATIONS_DIR + name, "utf8")) }));

describe("migrations", () => {
  it("are found and declare functions (the scan below is not vacuous)", () => {
    const functionCount = migrations
      .map(({ sql }) => sql.match(/create\s+(or\s+replace\s+)?function/gi)?.length ?? 0)
      .reduce((sum, n) => sum + n, 0);
    expect(migrations.length).toBeGreaterThan(0);
    expect(functionCount).toBeGreaterThan(0);
  });

  it("declare no security definer function (create or alter)", () => {
    const offending = migrations.filter(({ sql }) => /security\s+definer/i.test(sql)).map(({ name }) => name);
    expect(offending, "migrations with `security definer` (must be security invoker)").toEqual([]);
  });
});
