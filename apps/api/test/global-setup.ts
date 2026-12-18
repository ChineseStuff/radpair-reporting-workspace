import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

/** Applies migrations to the test database (created if missing) before any test file runs. */
export default function setup() {
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: resolve(import.meta.dirname, ".."),
    env: process.env,
    stdio: "pipe",
  });
}
