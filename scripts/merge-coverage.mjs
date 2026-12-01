import fs from 'node:fs';
import path from 'node:path';
import { CoverageReport } from 'monocart-coverage-reports';

const rootDir = process.cwd();
const e2eJsonPath = path.resolve(rootDir, 'coverage', 'coverage-final.json');
const unitJsonPath = path.resolve(rootDir, 'coverage-unit', 'coverage-final.json');

function normalizeEntries(rawMap) {
  const normalized = new Map();
  for (const [key, entry] of Object.entries(rawMap)) {
    const cleanKey = key.replace(/\\/g, '/');
    const srcIdx = cleanKey.indexOf('src/');
    if (srcIdx < 0) continue;
    const relPath = cleanKey.slice(srcIdx);
    if (!/\.(ts|tsx)$/.test(relPath) || relPath.endsWith('.d.ts')) continue;
    const absPath = path.resolve(rootDir, relPath);
    if (!fs.existsSync(absPath)) continue;

    normalized.set(absPath, {
      ...entry,
      path: absPath,
    });
  }
  return normalized;
}

function getStatementCoverageRatio(entry) {
  if (!entry?.s) return { covered: 0, total: 0, pct: 0 };
  const vals = Object.values(entry.s);
  const covered = vals.filter((c) => c > 0).length;
  return { covered, total: vals.length, pct: vals.length > 0 ? covered / vals.length : 0 };
}

function getCoveredLinesSet(entry) {
  const lines = new Set();
  if (!entry) return lines;
  if (entry.l) {
    for (const [line, count] of Object.entries(entry.l)) {
      if (count > 0) lines.add(Number(line));
    }
  }
  if (entry.statementMap && entry.s) {
    for (const [id, loc] of Object.entries(entry.statementMap)) {
      if ((entry.s[id] ?? 0) > 0 && loc?.start?.line) {
        for (let ln = loc.start.line; ln <= (loc.end?.line ?? loc.start.line); ln++) {
          lines.add(ln);
        }
      }
    }
  }
  return lines;
}

function getCoveredFuncLinesSet(entry) {
  const lines = new Set();
  if (!entry?.fnMap || !entry?.f) return lines;
  for (const [id, meta] of Object.entries(entry.fnMap)) {
    if ((entry.f[id] ?? 0) > 0) {
      const ln = meta?.decl?.start?.line ?? meta?.loc?.start?.line;
      if (ln) lines.add(ln);
    }
  }
  return lines;
}

/**
 * Une a cobertura de duas entradas Istanbul (Vitest + Playwright) sem duplicar statementMaps
 * gerados por parsers V8 ligeiramente diferentes.
 */
function unionEntriesWithoutDuplication(e2eEntry, unitEntry) {
  const e2eStat = getStatementCoverageRatio(e2eEntry);
  const unitStat = getStatementCoverageRatio(unitEntry);

  if (!unitEntry || unitStat.covered === 0) return e2eEntry;
  if (!e2eEntry || e2eStat.covered === 0) return unitEntry;

  // Escolhe a entrada com maior percentual de cobertura real como base AST única
  const pickE2e =
    e2eStat.pct > unitStat.pct ||
    (e2eStat.pct === unitStat.pct && e2eStat.covered >= unitStat.covered);
  const [baseRaw, other] = pickE2e ? [e2eEntry, unitEntry] : [unitEntry, e2eEntry];
  const base = JSON.parse(JSON.stringify(baseRaw));

  const otherCoveredLines = getCoveredLinesSet(other);
  const otherCoveredFnLines = getCoveredFuncLinesSet(other);

  // Propaga linhas/statements cobertos na outra suíte para o mapa base
  if (base.statementMap && base.s) {
    for (const [id, loc] of Object.entries(base.statementMap)) {
      if ((base.s[id] ?? 0) === 0 && loc?.start?.line && otherCoveredLines.has(loc.start.line)) {
        base.s[id] = 1;
      }
    }
  }

  // Propaga funções cobertas na outra suíte
  if (base.fnMap && base.f) {
    for (const [id, meta] of Object.entries(base.fnMap)) {
      const ln = meta?.decl?.start?.line ?? meta?.loc?.start?.line;
      if ((base.f[id] ?? 0) === 0 && ln && otherCoveredFnLines.has(ln)) {
        base.f[id] = 1;
      }
    }
  }

  // Propaga branches cuja linha específica foi executada na outra suíte
  if (base.branchMap && base.b) {
    for (const [id, meta] of Object.entries(base.branchMap)) {
      const counts = base.b[id];
      const locs = meta?.locations;
      if (!Array.isArray(counts) || !Array.isArray(locs)) continue;
      for (let i = 0; i < counts.length; i++) {
        const ln = locs[i]?.start?.line;
        if (counts[i] === 0 && ln && otherCoveredLines.has(ln)) {
          counts[i] = 1;
        }
      }
    }
  }

  return base;
}

async function main() {
  const e2eMap = fs.existsSync(e2eJsonPath)
    ? normalizeEntries(JSON.parse(fs.readFileSync(e2eJsonPath, 'utf-8')))
    : new Map();
  const unitMap = fs.existsSync(unitJsonPath)
    ? normalizeEntries(JSON.parse(fs.readFileSync(unitJsonPath, 'utf-8')))
    : new Map();

  const allPaths = new Set([...e2eMap.keys(), ...unitMap.keys()]);
  const merged = {};
  for (const absPath of allPaths) {
    const combined = unionEntriesWithoutDuplication(e2eMap.get(absPath), unitMap.get(absPath));
    if (combined) {
      merged[absPath] = combined;
    }
  }

  const mcr = new CoverageReport({
    name: 'Voe Junto — Cobertura Combinada (Vitest + Playwright E2E)',
    outputDir: './coverage',
    clean: false,
    reports: [
      ['console-details', { metrics: ['statements', 'branches', 'functions', 'lines'] }],
      ['html', { subdir: '.' }],
      ['json-summary'],
    ],
  });

  await mcr.add(merged);
  await mcr.generate();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
