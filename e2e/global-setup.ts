import { clearRawCoverage, isCoverageEnabled } from './coverage';

export default async function globalSetup() {
  if (isCoverageEnabled()) {
    clearRawCoverage();
  }
}
