#!/usr/bin/env node
/**
 * Safe production configuration preflight.
 * Never prints secret values.
 */
import {
  formatProductionConfigReport,
  validateProductionConfig,
} from "../src/lib/release/production-config.server.ts";

const strictAppUrl = process.argv.includes("--strict-app-url");
const checks = validateProductionConfig(process.env, { strictAppUrl });
const report = formatProductionConfigReport(checks);
console.log(report);
const failed = checks.filter((check) => !check.ok).length;
process.exit(failed > 0 ? 1 : 0);
