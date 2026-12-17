import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const envFilePath = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../.env.development",
);

if (!existsSync(envFilePath)) {
  throw new Error(
    `The Supabase suite reads ${envFilePath}. Run it from a checkout with a local Supabase stack.`,
  );
}
process.loadEnvFile(envFilePath);

// This suite creates and deletes users, so it must never reach a deployed
// database, whatever .env.development happens to say.
["SUPABASE_URL", "SUPABASE_POSTGRES_URL"].forEach((name) => {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`The Supabase suite needs ${name} in ${envFilePath}.`);
  }
  const { hostname } = new URL(value);
  if (hostname !== "127.0.0.1" && hostname !== "localhost") {
    throw new Error(
      `The Supabase suite only runs against a local stack, and ${name} points at ${hostname}.`,
    );
  }
});
