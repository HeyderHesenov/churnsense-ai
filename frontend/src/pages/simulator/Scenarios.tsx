/**
 * "Compare scenarios": up to four responses kept as they came, beside the one
 * on screen. A pin holds the server's echo of its assumptions and the point
 * at its cut, so each row's figures are exactly a response's; nothing is
 * subtracted from anything. Only figures for the assumptions set can be
 * pinned, and Apply sets a pin's assumptions and cut again, for the API to
 * answer afresh. Pins live as long as the page: the page holds them
 * (``usePins``), so a tab change keeps them, and nothing stores them anywhere.
 */
import { useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import type { Sweep } from '../../api/queries';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, Tag } from '../../components/ui/Surface';
import { cut, cutKey, int, signedMoney } from '../../lib/format';
import { pinSummary, recallText, t } from './copy';
import { samePin, type Pin, type Selection } from './simulator';
import styles from './Simulator.module.css';

/** Four, as the artboard has it: more rows than that stop being a comparison. */
const MAX_PINS = 4;

export type PinRow = Pin & { id: number };

/** The page's pins: in memory, as long as the page is open. */
export function usePins() {
  const [pins, setPins] = useState<PinRow[]>([]);
  const next = useRef(1);
  return { pins, setPins, next };
}

export type Pins = ReturnType<typeof usePins>;

/** What pinning now would keep, and whether it may: one rule for every pin button. */
export function pinning(
  store: Pins,
  sweep: Sweep | undefined,
  selected: Selection | null,
  current: boolean,
) {
  const { pins } = store;
  const point = sweep && selected ? sweep.points[selected.index] : undefined;
  const candidate =
    sweep && selected && point
      ? {
          assumptions: sweep.assumptions,
          t: selected.following ? '' : cutKey(point.threshold),
          point,
          churners: sweep.churners,
          atRecommendation: selected.index === selected.recommended,
        }
      : null;
  const pinned = candidate !== null && pins.some((pin) => samePin(pin, candidate));
  const full = pins.length >= MAX_PINS;
  const canPin = current && candidate !== null && !pinned && !full;
  // English source, drawn through ``t``.
  const why = pinned
    ? 'These figures are pinned.'
    : full
      ? 'Four scenarios are pinned: remove one to pin another.'
      : !current
        ? 'Only figures for the assumptions set can be pinned.'
        : null;

  const pin = () => {
    if (!canPin) return;
    const id = store.next.current++;
    store.setPins((all) => [...all, { ...candidate, id }]);
  };
  return { candidate, canPin, why, pin, count: pins.length };
}

export type Pinning = ReturnType<typeof pinning>;

interface PinButtonProps {
  pinning: Pinning;
  /** The id of the line saying why it cannot pin. */
  whyId: string;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * "Pin scenario", with "(n/4)" once something is pinned (SI-4), and why not, when it
 * cannot. The count is read once, in words.
 */
export function PinButton({ pinning: state, whyId, ref }: PinButtonProps) {
  return (
    <div className={styles.pinRow}>
      <Button
        ref={ref}
        variant="sim"
        size="md"
        aria-disabled={!state.canPin}
        aria-describedby={state.why ? whyId : undefined}
        onClick={state.pin}
      >
        {t('Pin scenario')}
        {state.count > 0 && (
          <span aria-hidden="true"> {t('({0}/{1})', state.count, MAX_PINS)}</span>
        )}
      </Button>
      <span className="sr">{t('{0} of {1} pinned', state.count, MAX_PINS)}</span>
      {state.why && (
        <p id={whyId} className={styles.pinWhy}>
          {t(state.why)}
        </p>
      )}
    </div>
  );
}

interface ScenariosProps {
  store: Pins;
  pinning: Pinning;
  /** The figures shown are the response to the assumptions set. */
  current: boolean;
  onApply: (pin: Pin) => void;
}

export function Scenarios({ store, pinning: state, current, onApply }: ScenariosProps) {
  const { pins, setPins } = store;
  const { candidate } = state;
  const pinButton = useRef<HTMLButtonElement>(null);
  const removes = useRef(new Map<number, HTMLButtonElement>());
  const remove = (id: number) => {
    const at = pins.findIndex((p) => p.id === id);
    const rest = pins.filter((p) => p.id !== id);
    flushSync(() => setPins(rest));
    const target = rest[at] ?? rest[at - 1];
    (target ? removes.current.get(target.id) : pinButton.current)?.focus();
  };

  return (
    <Card titleId="scenarios-title" variant="flush" className={styles.scenarios}>
      <div className={styles.scenariosHead}>
        <CardHeader
          id="scenarios-title"
          title={t('Compare scenarios')}
          subtitle={t(
            'Pin up to four sets of assumptions and compare them against what is on screen now.',
          )}
        />
        <PinButton pinning={state} whyId="pin-why" ref={pinButton} />
      </div>
      {pins.length === 0 ? (
        <p className={styles.emptyPins}>
          {t(
            'Nothing pinned yet. Pin this scenario, change an assumption and pin again to compare them side by side.',
          )}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.pins}>
            <caption className="sr">{t('Pinned scenarios')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('Assumptions')}</th>
                <th scope="col">{t('Cut')}</th>
                <th scope="col">{t('Flagged')}</th>
                <th scope="col">{t('Recall')}</th>
                <th scope="col">{t('Net')}</th>
                <th scope="col">
                  <span className="sr">{t('Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {current && candidate && (
                <tr className={styles.nowRow}>
                  <td>
                    <Tag tone="sim">{t('NOW')}</Tag> {pinSummary(candidate.assumptions)}
                  </td>
                  <td data-label={t('Cut')}>{cut(candidate.point.threshold)}</td>
                  <td data-label={t('Flagged')}>{int(candidate.point.flagged)}</td>
                  <td data-label={t('Recall')}>
                    {recallText(candidate.point, candidate.churners)}
                  </td>
                  <td data-label={t('Net')}>
                    {signedMoney(candidate.point.net_benefit, candidate.assumptions.currency)}
                  </td>
                  <td className={styles.pinEmpty} />
                </tr>
              )}
              {pins.map((p) => {
                const name = t('{0} at {1}', pinSummary(p.assumptions), cut(p.point.threshold));
                return (
                  <tr key={p.id}>
                    <td>{pinSummary(p.assumptions)}</td>
                    <td data-label={t('Cut')}>
                      {cut(p.point.threshold)}
                      {p.atRecommendation && <Tag>{t('REC')}</Tag>}
                    </td>
                    <td data-label={t('Flagged')}>{int(p.point.flagged)}</td>
                    <td data-label={t('Recall')}>{recallText(p.point, p.churners)}</td>
                    <td data-label={t('Net')}>
                      {signedMoney(p.point.net_benefit, p.assumptions.currency)}
                    </td>
                    <td className={styles.pinActions}>
                      <Button
                        size="xs"
                        variant="ghost"
                        aria-label={t('Apply {0}', name)}
                        onClick={() => onApply(p)}
                      >
                        {t('Apply')}
                      </Button>
                      <Button
                        ref={(element) => {
                          if (element) removes.current.set(p.id, element);
                          else removes.current.delete(p.id);
                        }}
                        size="xs"
                        variant="quiet"
                        aria-label={t('Remove {0}', name)}
                        onClick={() => remove(p.id)}
                      >
                        {t('Remove')}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
