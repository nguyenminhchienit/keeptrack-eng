import { execSync } from "node:child_process";

// Remove every account the tests created (*@example.test), including their classes.
export default function globalTeardown() {
  execSync("npx tsx scripts/e2e-user.ts --cleanup", { stdio: "inherit" });
}
