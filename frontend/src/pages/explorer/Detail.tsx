/**
 * One customer beside the list: the served probability and band, ten of the
 * model's inputs, a link to the customer's own page, and, on request, what
 * moved the score (the server's attributions). Previous and next walk the
 * filtered, sorted list.
 */
import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import { ApiError } from '../../api/client';
import {
  useCustomer,
  useExplanations,
  type CustomerDetail,
  type CustomerFeatures,
  type ExplainResponse,
} from '../../api/queries';
import { hrefTo } from '../../app/params';
import { Link } from '../../app/router';
import { icons } from '../../components/icons';
import { BandLabel, OutcomePill } from '../../components/ui/Badges';
import { Button, IconButton } from '../../components/ui/Button';
import { CopyId } from '../../components/ui/CopyId';
import { ServerText } from '../../components/ui/ServerText';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { cents, cut, probabilityPct, signedPoints } from '../../lib/format';
import { categoryValue, COMPACT, isFeature } from '../../lib/labels';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { CUSTOMER_PARAMS } from '../customer/customer';
import { explanationMeta, explanationNote } from './copy';
import { DETAIL_ID, DETAIL_TITLE_ID } from './explorer';
import { t } from './messages';
import styles from './Detail.module.css';

/** The inputs the panel lists, in the artboard's order. */
const ATTRIBUTES = [
  'tenure',
  'Contract',
  'MonthlyCharges',
  'TotalCharges',
  'InternetService',
  'PaymentMethod',
  'TechSupport',
  'OnlineSecurity',
  'PaperlessBilling',
  'SeniorCitizen',
] as const satisfies readonly (keyof CustomerFeatures)[];

function attribute(key: (typeof ATTRIBUTES)[number], features: CustomerFeatures): string {
  if (key === 'tenure') return t('{0} mo', features.tenure);
  if (key === 'MonthlyCharges' || key === 'TotalCharges') return cents(features[key]);
  if (key === 'SeniorCitizen') return t(features.SeniorCitizen === '1' ? 'Yes' : 'No');
  return categoryValue(features[key]);
}

/** Below this width the panel is a full-screen sheet over the page, and modal while open. */
const PHONE = '(max-width: 600px)';

/** What Tab moves between inside the sheet. */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])';

/**
 * On a phone the panel covers the page: Esc closes it and Tab stays inside it,
 * as in any dialog. Wider, it sits beside the list and the page goes on around it.
 */
function useSheet(panel: RefObject<HTMLElement | null>, sheet: boolean, onClose: () => void) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!sheet) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const box = panel.current;
      // The navigation drawer, open over it, makes the page inert: the drawer has the keys.
      if (!box || box.closest('[inert]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const now = document.activeElement;
      const inside = now instanceof Node && box.contains(now);
      if (event.shiftKey && (!inside || now === first || now.id === DETAIL_TITLE_ID)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || now === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [panel, sheet]);
}

/** How many attributions the panel draws: the strongest, as the API orders them. */
const SHOWN = 7;

/** The attributions' heading: where the reader continues while they are computed. */
const MOVED_ID = 'detail-moved';

interface DetailProps {
  id: string;
  /** Whether previous and next can go anywhere from here. */
  canStep: boolean;
  /** A step to another page is fetching it. */
  stepping: boolean;
  /** The way the last step from this customer went, if it failed. */
  failed: 1 | -1 | null;
  /** The customer is not on the page the list shows. */
  offList: boolean;
  onStep: (direction: 1 | -1) => void;
  onClose: () => void;
  /** The reader has asked for this customer's attributions. */
  explained: boolean;
  onExplain: () => void;
}

/**
 * Previous and next are never disabled outright: a focused button that
 * became disabled would drop the focus. With nowhere to go they say so (and
 * ``onStep`` does nothing); while a step loads, another press makes a new step.
 */
export function Detail({
  id,
  canStep,
  stepping,
  failed,
  offList,
  onStep,
  onClose,
  explained,
  onExplain,
}: DetailProps) {
  const customer = useCustomer(id);
  const missing = customer.error instanceof ApiError && customer.error.status === 404;
  const sheet = useMediaQuery(PHONE);
  const panel = useRef<HTMLElement>(null);
  useSheet(panel, sheet, onClose);
  return (
    <aside
      ref={panel}
      id={DETAIL_ID}
      // A sheet over the whole page is a dialog; beside the list, a complementary region.
      role={sheet ? 'dialog' : undefined}
      aria-modal={sheet ? true : undefined}
      aria-label={t('Customer detail')}
      aria-busy={stepping}
      className={styles.detail}
      data-sheet={sheet}
    >
      <div className={styles.head}>
        <div className={styles.name}>
          <h2 id={DETAIL_TITLE_ID} tabIndex={-1} className={styles.title} translate="no">
            {id}
          </h2>
          <CopyId id={id} />
        </div>
        <div className={styles.actions}>
          <IconButton
            label={t('Previous customer in the list')}
            size="sm"
            aria-disabled={!canStep}
            onClick={() => onStep(-1)}
          >
            <icons.chevronLeft size={14} />
          </IconButton>
          <IconButton
            label={t('Next customer in the list')}
            size="sm"
            aria-disabled={!canStep}
            onClick={() => onStep(1)}
          >
            <icons.chevronRight size={14} />
          </IconButton>
          <IconButton label={t('Close detail')} size="sm" onClick={onClose}>
            <icons.close size={13} />
          </IconButton>
        </div>
      </div>
      {offList && (
        <p className={styles.note}>
          {t('Previous and next walk the rows shown; this customer is not among them.')}
        </p>
      )}
      <p role="status" className={failed ? styles.note : 'sr'}>
        {failed &&
          (failed === 1
            ? t('The next customer could not be loaded.')
            : t('The previous customer could not be loaded.'))}
      </p>
      {customer.isPending ? (
        <Skeleton label={t('Loading the customer')} rows={4} />
      ) : missing ? (
        <p role="status" className={styles.note}>
          {t('There is no customer {=0} in the book.', id)}
        </p>
      ) : customer.isError ? (
        <ErrorState inline onRetry={() => void customer.refetch()} focusTo={DETAIL_TITLE_ID}>
          {t('This customer could not be loaded.')}
        </ErrorState>
      ) : (
        <Profile detail={customer.data} explained={explained} onExplain={onExplain} />
      )}
    </aside>
  );
}

function Profile({
  detail,
  explained,
  onExplain,
}: {
  detail: CustomerDetail;
  explained: boolean;
  onExplain: () => void;
}) {
  const response = useExplanations(explained ? [detail.id] : []);
  const explanation = response.data?.explanations.find((e) => e.customer_id === detail.id);
  return (
    <>
      <div className={styles.score}>
        <div>
          <p className={styles.label}>{t('Churn probability')}</p>
          <p className={styles.probability}>{probabilityPct(detail.churn_probability)}</p>
        </div>
        <div className={styles.band}>
          <BandLabel band={detail.risk_band} inked />
          <span className={detail.flagged ? styles.flagged : styles.muted}>
            {detail.flagged ? t('Flagged at {0}', cut(detail.threshold)) : t('Not flagged')}
          </span>
        </div>
      </div>

      <dl className={styles.attributes}>
        {ATTRIBUTES.map((key) => (
          <div key={key} className={styles.attribute}>
            <dt>{t(COMPACT[key])}</dt>
            <dd>{attribute(key, detail.features)}</dd>
          </div>
        ))}
      </dl>

      <p className={styles.note}>
        <Link to={hrefTo('/customer', CUSTOMER_PARAMS, { id: detail.id })} className={styles.link}>
          {t('Open {=0} on the Single customer page', detail.id)}
        </Link>
      </p>

      <div className={styles.moved}>
        <h3 id={MOVED_ID} tabIndex={-1} className={styles.movedTitle}>
          {t('What moved this score')}
        </h3>
        <span className={styles.meta}>
          {explanation ? (
            explanationMeta(explanation)
          ) : (
            <OutcomePill outcome={detail.outcome} partition={detail.partition} />
          )}
        </span>
      </div>

      {explanation && response.data ? (
        <Attributions explanation={explanation} response={response.data} />
      ) : response.isFetching ? (
        <Skeleton label={t('Computing attributions')} rows={3} rowHeight={18} />
      ) : (
        <>
          {response.isError && (
            <p role="status" className={styles.note}>
              {t('Attributions are unavailable right now.')}
            </p>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              if (explained) void response.refetch();
              else onExplain();
              // The button goes while they are computed: the reader continues at their heading.
              document.getElementById(MOVED_ID)?.focus();
            }}
          >
            {t('Explain this customer')}
          </Button>
        </>
      )}
    </>
  );
}

function Attributions({
  explanation,
  response,
}: {
  explanation: ExplainResponse['explanations'][number];
  response: ExplainResponse;
}) {
  const shown = explanation.contributions.slice(0, SHOWN);
  // The bars run to the strongest attribution shown (the API orders them).
  const largest = Math.max(...shown.map((c) => Math.abs(c.shap_value)), Number.EPSILON);
  return (
    <>
      <ol aria-label={t('Attributions')} className={styles.bars}>
        {shown.map((c) => {
          const value = signedPoints(c.shap_value);
          const direction = value.startsWith('+')
            ? 'raises'
            : value.startsWith('−')
              ? 'lowers'
              : 'none';
          return (
            <li key={c.feature} className={styles.bar}>
              <span className={styles.barLabel}>
                {/* Named by its feature code; a code the page does not know keeps the API's label. */}
                {isFeature(c.feature) ? t(COMPACT[c.feature]) : <ServerText text={c.label} />}
              </span>
              <Bar share={Math.abs(c.shap_value) / largest} direction={direction} />
              <span className={styles.barValue} data-direction={direction}>
                {value}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={styles.note}>{explanationNote(response)}</p>
    </>
  );
}

/** The track's width in SVG units: the axis at its middle, each side half of it. */
const TRACK = 100;
const MIDDLE = TRACK / 2;

/**
 * One attribution's bar, drawn from the middle axis to the right (raises) or
 * the left (lowers), as a share of the strongest one shown: geometry only, in
 * SVG attributes, so no style is set.
 */
function Bar({ share, direction }: { share: number; direction: 'raises' | 'lowers' | 'none' }) {
  const width = share * MIDDLE;
  return (
    <svg
      className={styles.track}
      viewBox={`0 0 ${String(TRACK)} 10`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {direction !== 'none' && (
        <rect
          className={styles.fill}
          data-direction={direction}
          x={direction === 'raises' ? MIDDLE : MIDDLE - width}
          y={0}
          width={width}
          height={10}
        />
      )}
      <line className={styles.axis} x1={MIDDLE} x2={MIDDLE} y1={0} y2={10} />
    </svg>
  );
}
