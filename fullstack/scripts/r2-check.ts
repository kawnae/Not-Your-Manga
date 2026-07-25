/**
 * Checks that required R2 env names are present without printing secret values.
 * Usage: npm run r2:check --workspace=fullstack
 */

const required = [
  "R2_ACCOUNT_ID",
  "R2_BUCKET_NAME",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
] as const;

let missing = 0;
for (const name of required) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    console.error(`missing ${name}`);
    missing += 1;
  } else {
    console.log(`ok ${name} (length=${value.length})`);
  }
}

if (missing > 0) {
  console.error(`r2:check failed (${missing} missing)`);
  process.exit(1);
}

console.log("r2:check passed");
