import { test as base, expect } from '@playwright/test';
import { flushPageCoverage, startPageCoverage } from './coverage';

export const test = base.extend({
  page: async ({ page }, use) => {
    await startPageCoverage(page);
    await use(page);
    await flushPageCoverage(page);
  },
});

export { expect, startPageCoverage, flushPageCoverage };
