/**
 * The V2 Preview's source, read as text: what every file of it must and must
 * not hold, whichever page it is on.
 */
import { CAUSAL } from '../test/wording';
import { V2_API_PATHS, V2_HISTORY_API_PATHS } from './api';
import * as copy from './copy';
import { CANONICAL_FIELDS, REQUIRED, STATUSES } from './fields';
import { SESSION_PATH } from './public/session';
import { V2_ROUTES } from './routes';
import { WORKFLOW_API_PATHS, WORKFLOW_ROOT } from './workflow/api';
import * as workflowCopy from './workflow/copy';

const sources = Object.entries(
  import.meta.glob<string>(['./**/*.tsx', './**/*.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
).filter(([path]) => !path.includes('.test.') && !path.startsWith('./test/'));

/**
 * The local workflow preview's files: the only ones that may name an M3 or M4
 * contract, because they request ``/api/v2/workflow``. The pages of M1 and M2
 * still may not.
 */
const WORKFLOW_FILES = new Set([
  './pages/ActionsPage.tsx',
  './pages/ActionsRulesPage.tsx',
  './pages/MeasurePage.tsx',
  './pages/MeasureRulesPage.tsx',
  './pages/TaskPage.tsx',
  './pages/account/Tasks.tsx',
  './pages/actions/TaskRows.tsx',
  './pages/actions/TaskTable.tsx',
  './pages/actions/WorkList.tsx',
  './pages/actions/list.ts',
  './pages/measure/Declare.tsx',
  './pages/measure/Enroll.tsx',
  './pages/measure/Experiments.tsx',
  './pages/measure/Outcomes.tsx',
  './pages/measure/RecordOutcome.tsx',
  './pages/measure/Result.tsx',
  './pages/measure/SmallestDifference.tsx',
  './pages/measure/messages.ts',
  './pages/measure/written.ts',
  './pages/task/Afterwards.tsx',
  './pages/task/NextStep.tsx',
  './pages/task/Prepare.tsx',
  './pages/task/Record.tsx',
  './pages/task/messages.ts',
  './workflow/AccountTasks.tsx',
  './workflow/api.ts',
  './workflow/copy.ts',
  './workflow/messages.ts',
  './workflow/parts.tsx',
  './workflow/plan/PlanCall.tsx',
  './workflow/plan/WorkspaceNotices.tsx',
  './workflow/plan/messages.ts',
  './workflow/plan/offer.ts',
]);

/** ``source`` without its comments: what runs, not what explains it. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/** A quoted string literal ('…' or "…"); template literals stay code, ``${…}`` and all. */
const QUOTED = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;

/** ``source``'s code with every quoted literal emptied: its identifiers, not its words. */
function withoutLiterals(source: string): string {
  return code(source).replace(QUOTED, "''");
}

/** The quoted literals in ``source``'s code. */
function literals(source: string): string[] {
  return code(source).match(QUOTED) ?? [];
}

/**
 * What an M3/M4 contract looks like inside a literal: an endpoint
 * (``/experiments``, ``/retention-metrics``), a field (``experiment_id``,
 * ``outcome_window_days``, ``action_status``, ``retention_metric``) or a
 * schema name (``ExperimentOutcome``). English prose a fixed API sentence
 * carries ("evidence of … business outcomes") is none of these.
 */
const CONTRACT_IN_LITERAL =
  /\/(?:experiments?|outcomes?|playbooks?|actions?|retention[-_]metrics?)\b|\b(?:experiments?|outcomes?|playbooks?|actions?)_\w+|\w+_(?:experiments?|outcomes?|playbooks?)\b|retention_metric|\b(?:Experiment|Outcome|Playbook|Action|RetentionMetric)[A-Z]\w*/;

/** One thing had two names, on two pages or on one: the names that went. */
const OTHER_NAMES =
  /[Дд]емоданн|утверждения человеком|страницы задач|«Остались»|«Ушли»|günə yenilənir|Tapşırıqlar səhifəsi|Bu cəhdi saxla|'Saxla və|'(?:Qalıb|Ayrılıb) kimi/;

describe('the V2 source', () => {
  it.each(sources)('%s has one name for one thing, in Azerbaijani and Russian', (_path, source) => {
    expect(OTHER_NAMES.exec(source)?.[0]).toBeUndefined();
  });

  it('has files to check', () => {
    expect(sources.length).toBeGreaterThan(15);
  });

  it.each(sources)('%s sets no style attribute and writes no HTML', (_path, source) => {
    expect(source).not.toMatch(/\bstyle=/);
    // ``style: 'currency'`` is an Intl.NumberFormat option, not a style.
    expect(source.replaceAll("style: 'currency'", '')).not.toMatch(
      /\bstyle\s*:|\.style\b|setAttribute\(\s*['"]style/,
    );
    expect(source).not.toMatch(/\bcssVars\b/);
    expect(source).not.toMatch(/dangerouslySetInnerHTML|innerHTML|\beval\(/);
  });

  it.each(sources)('%s makes no causal claim', (_path, source) => {
    expect(source).not.toMatch(CAUSAL);
  });

  it.each(sources)('%s stores nothing in the browser', (_path, source) => {
    expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
  });

  it.each(sources.filter(([path]) => !WORKFLOW_FILES.has(path)))(
    '%s asks for no M3 or M4 contract: only the workflow files do',
    (_path, source) => {
      // No identifier of the code names one, and no literal holds one's endpoint,
      // field or schema name. Fixed API sentences kept as dictionary keys may use
      // the English word ("outcomes"): a word in a sentence requests nothing.
      expect(withoutLiterals(source)).not.toMatch(
        /experiment|outcome|playbook|action_|retention_metric/i,
      );
      // A page's own address ('/v2/actions') is where a link goes, not a request.
      const pages = new Set(V2_ROUTES.map((route) => `'${route.path}'`));
      expect(
        literals(source).filter(
          (literal) =>
            !pages.has(literal.replace(/^"(.*)"$/, "'$1'")) && CONTRACT_IN_LITERAL.test(literal),
        ),
      ).toEqual([]);
    },
  );

  it('lists workflow files that exist', () => {
    const paths = new Set(sources.map(([path]) => path));
    expect([...WORKFLOW_FILES].filter((path) => !paths.has(path))).toEqual([]);
  });

  it.each(sources.filter(([path]) => WORKFLOW_FILES.has(path)))(
    '%s sends no field the server derives',
    (_path, source) => {
      // A request names what a person chooses; the server sets these and refuses them.
      for (const field of [
        'actor_id',
        'created_at',
        'recorded_at',
        'assigned_at',
        'source_system:',
        'provenance:',
        'evidence:',
        'baseline_mrr',
        'arm:',
      ]) {
        const sent = [...code(source).matchAll(/json:\s*(\{[^}]*\}|[a-z]+)/g)].map((m) => m[1]);
        expect(sent.filter((body) => body?.includes(field))).toEqual([]);
      }
    },
  );

  it.each(sources)('%s reads no uploaded file in the browser', (_path, source) => {
    expect(source).not.toMatch(/FileReader|\.text\(\)|\.arrayBuffer\(\)|\.stream\(\)/);
  });

  it('names only its own pages, the M1/M2 routes, the workflow root and the session under /v2', () => {
    // Cohorts comes with release 2, which these tests do not open.
    const pages = new Set([...V2_ROUTES.map((route) => route.path), '/v2/cohorts']);
    // The public demo's session is a V2 path too: requested by public/session alone.
    const api = new Set<string>([
      ...V2_API_PATHS,
      ...V2_HISTORY_API_PATHS,
      WORKFLOW_ROOT,
      SESSION_PATH,
    ]);
    for (const [path, source] of sources) {
      for (const [literal] of source.matchAll(/['"`]\/v2[^'"`$?]*/g)) {
        const target = literal.slice(1);
        expect(pages.has(target) || api.has(target), `${path}: ${target}`).toBe(true);
      }
    }
  });
});

describe('the V2 copy', () => {
  const words = JSON.stringify(copy);

  it('makes no causal claim and no forecast of revenue', () => {
    expect(words).not.toMatch(CAUSAL);
    expect(copy.EXPOSED_MRR).toMatch(/not a forecast of lost revenue/);
    expect(copy.EXPOSED_MRR).toMatch(/not revenue saved or recoverable/);
  });

  it('keeps the two tools apart, and the data synthetic', () => {
    expect(copy.BOUNDARY.body).toMatch(/not added to the portfolio demo/);
    expect(copy.NOT_SAVED.body).toMatch(/Nothing is imported, stored or added to the portfolio/);
    expect(copy.SYNTHETIC.body).toMatch(/not your file and not real customers/);
    expect(copy.SYNTHETIC.body).toMatch(/not a model/);
  });
});

describe('the workflow copy', () => {
  const words = JSON.stringify(workflowCopy);

  it('makes no causal claim and no claim of impact', () => {
    expect(words).not.toMatch(CAUSAL);
    expect(words).not.toMatch(/treatment caused|campaign improved|proven impact|revenue saved by/i);
  });

  it('carries the synthetic banner word for word, and says what a link is not', () => {
    expect(workflowCopy.SYNTHETIC_FACTS_BANNER).toBe(
      'Synthetic demo outcomes — illustrative only, not real customer results.',
    );
    expect(workflowCopy.TEMPORAL_LINK.body).toMatch(
      /does not show that the task changed the outcome/,
    );
    expect(workflowCopy.DESCRIPTIVE_ONLY.body).toMatch(/No statistical test is run/);
    expect(workflowCopy.MANUAL_ONLY.body).toMatch(/Nothing is sent to a customer/);
  });

  it('requests only the workflow’s own routes', () => {
    for (const path of WORKFLOW_API_PATHS) expect(path.startsWith(`${WORKFLOW_ROOT}/`)).toBe(true);
  });
});

describe('the contract the Data Hub offers', () => {
  it('is the generated schema’s fields, required ones and statuses', () => {
    expect(CANONICAL_FIELDS).toHaveLength(20);
    expect(REQUIRED).toEqual(['account_external_id', 'as_of_date', 'status', 'mrr', 'currency']);
    expect(STATUSES).toEqual(['trialing', 'active', 'past_due', 'paused', 'canceled']);
  });
});
