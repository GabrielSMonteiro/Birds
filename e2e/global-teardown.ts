import fs from 'node:fs';
import path from 'node:path';
import { CoverageReport } from 'monocart-coverage-reports';
import { coverageOptions, isCoverageEnabled, RAW_COVERAGE_DIR } from './coverage';

export default async function globalTeardown() {
  if (!isCoverageEnabled()) return;
  if (!fs.existsSync(RAW_COVERAGE_DIR)) return;

  const files = fs.readdirSync(RAW_COVERAGE_DIR).filter((f) => f.endsWith('.json'));
  if (files.length === 0) return;

  const mcr = new CoverageReport(coverageOptions);
  for (const file of files) {
    const raw = fs.readFileSync(path.join(RAW_COVERAGE_DIR, file), 'utf-8');
    const entries = JSON.parse(raw);
    await mcr.add(entries);
  }

  await mcr.generate();
  fs.rmSync(RAW_COVERAGE_DIR, { recursive: true, force: true });
}
