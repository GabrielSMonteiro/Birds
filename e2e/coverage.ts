import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { CoverageReportOptions } from 'monocart-coverage-reports';
import { transform } from 'esbuild';

export const RAW_COVERAGE_DIR = path.resolve(process.cwd(), 'coverage', '.raw');

export function isCoverageEnabled(): boolean {
  return process.env.COLLECT_COVERAGE === '1';
}

export function clearRawCoverage(): void {
  fs.rmSync(RAW_COVERAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(RAW_COVERAGE_DIR, { recursive: true });
}

export async function startPageCoverage(...pages: Page[]): Promise<void> {
  if (!isCoverageEnabled()) return;
  await Promise.all(
    pages.map((page) =>
      page.coverage.startJSCoverage({
        resetOnNavigation: false,
      })
    )
  );
}

export async function flushPageCoverage(...pages: Page[]): Promise<void> {
  if (!isCoverageEnabled()) return;
  fs.mkdirSync(RAW_COVERAGE_DIR, { recursive: true });

  for (const page of pages) {
    try {
      const entries = await page.coverage.stopJSCoverage();
      const filtered = entries.filter(
        (entry) =>
          entry.url.includes('127.0.0.1:5173/src/') &&
          /\.(ts|tsx)(\?|$)/.test(entry.url) &&
          !entry.url.includes('node_modules')
      );
      if (filtered.length > 0) {
        const filename = `v8-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
        fs.writeFileSync(path.join(RAW_COVERAGE_DIR, filename), JSON.stringify(filtered), 'utf-8');
      }
    } catch {
      // page may already be closed
    }
  }
}

export const coverageOptions: CoverageReportOptions = {
  name: 'Voe Junto — Cobertura E2E (Playwright)',
  outputDir: './coverage',
  clean: false,
  reports: [
    ['console-details', { metrics: ['statements', 'branches', 'functions', 'lines'] }],
    ['v8'],
    ['json'],
    ['json-summary'],
  ],
  entryFilter: (entry) =>
    entry.url.includes('/src/') &&
    /\.(ts|tsx)(\?|$)/.test(entry.url) &&
    !entry.url.includes('node_modules') &&
    !entry.url.includes('@vite'),
  sourcePath: (filePath, info) => {
    const normalized = filePath.replace(/\\/g, '/');
    const srcIdx = normalized.indexOf('src/');
    if (srcIdx >= 0) {
      return normalized.slice(srcIdx).split('?')[0];
    }
    if (info?.distFile) {
      const distNorm = String(info.distFile).replace(/\\/g, '/');
      const distSrcIdx = distNorm.indexOf('src/');
      if (distSrcIdx >= 0) {
        return distNorm.slice(distSrcIdx).split('?')[0];
      }
    }
    return normalized;
  },
  sourceFilter: (sourcePath) => {
    const normalized = sourcePath.replace(/\\/g, '/');
    return (
      normalized.startsWith('src/') &&
      /\.(ts|tsx)$/.test(normalized) &&
      !normalized.endsWith('.d.ts')
    );
  },
  all: {
    dir: ['./src'],
    filter: (filePath) => {
      const normalized = filePath.replace(/\\/g, '/');
      return /\.(ts|tsx)$/.test(normalized) && !normalized.endsWith('.d.ts');
    },
    transformer: async (entry) => {
      const isTsx = entry.url.endsWith('.tsx');
      const result = await transform(entry.source, {
        loader: isTsx ? 'tsx' : 'ts',
        jsx: 'automatic',
        sourcemap: true,
        sourcefile: entry.url,
        target: 'esnext',
      });
      entry.source = result.code;
      if (result.map) {
        entry.sourceMap = JSON.parse(result.map);
      }
    },
  },
};
