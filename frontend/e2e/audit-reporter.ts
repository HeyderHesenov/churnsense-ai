/**
 * Prints the run's API response audit (responseBodies.ts) at the end of every run, beside
 * the list reporter: how many API requests the tests' pages sent, how many bodies the
 * guard checked, and every request whose body was not checked, grouped, with why. The
 * list reporter prints no annotations, so without this the unchecked ones would be seen
 * only in the HTML report. A test with an unexpected one has already failed (fixtures.ts);
 * this makes the expected ones visible too.
 */
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { AUDIT_ATTACHMENT, summarize, type Audit, type TestAudit } from './responseBodies';

export default class AuditReporter implements Reporter {
  private readonly audits: TestAudit[] = [];

  onTestEnd(test: TestCase, result: TestResult): void {
    for (const attachment of result.attachments) {
      if (attachment.name !== AUDIT_ATTACHMENT || attachment.body === undefined) continue;
      const audit = JSON.parse(attachment.body.toString('utf8')) as Audit;
      this.audits.push({ title: test.titlePath().join(' › '), ...audit });
    }
  }

  onEnd(): void {
    if (this.audits.length === 0) return; // no test of the guard ran (a listing, a unit spec)
    for (const line of summarize(this.audits)) console.log(line);
  }

  printsToStdio(): boolean {
    return true;
  }
}
