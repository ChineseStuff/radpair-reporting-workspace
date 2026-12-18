import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

const envFile = resolve(import.meta.dirname, "../../.env");
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for API tests");

const testUrl = new URL(process.env.DATABASE_URL);
testUrl.pathname = "/radpair_test";
process.env.DATABASE_URL = testUrl.toString();

export default defineConfig({
  test: {
    name: "api",
    globalSetup: ["./test/global-setup.ts"],
    fileParallelism: false,
  },
});
