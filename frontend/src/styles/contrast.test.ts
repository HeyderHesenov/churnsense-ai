/**
 * The new design v4 text colours, read from the tokens themselves, each on the
 * ground it is drawn on: at least 4.5:1 (WCAG 1.4.3). A translucent ground is
 * laid over the one under it first. The figures the design gives are checked
 * here because no page shows these controls yet for the end-to-end axe pass.
 * Checked for both sets of values: today's, and the V2.5 look's over them.
 */
import tokens from './tokens.css?raw';
import v25 from './v25.css?raw';

/** Every ``--name: value;`` in ``css``, by name. */
function declared(css: string): Map<string, string> {
  return new Map(
    Array.from(css.matchAll(/--([\w-]+):\s*([^;]+);/g), ([, name, value]) => [
      name ?? '',
      (value ?? '').trim(),
    ]),
  );
}

/** Names the V2.5 look brings itself; every other one replaces a value of today. */
const NEW_IN_V25 = ['focus', 'model-0', 'model-1', 'model-2'];

const TODAY = declared(tokens);
const LOOKS = {
  today: TODAY,
  'V2.5': new Map([...TODAY, ...declared(v25)]),
} as const;
type Look = keyof typeof LOOKS;
const BOTH: Look[] = ['today', 'V2.5'];

it.each([
  ['tokens.css', tokens, 100],
  ['v25.css', v25, 80],
])(
  '%s defines each token once, so the colours checked here are the ones drawn',
  (_f, css, least) => {
    const names = Array.from(css.matchAll(/--([\w-]+):/g), ([, name]) => name);
    expect(names.length).toBeGreaterThan(least);
    expect(new Set(names).size).toBe(names.length);
  },
);

it('the V2.5 look replaces names that exist, and adds only the ones listed', () => {
  const added = [...declared(v25).keys()].filter((name) => !TODAY.has(name));
  expect(added.sort()).toEqual(NEW_IN_V25);
});

it('the V2.5 look has six type sizes', () => {
  const sizes = [...LOOKS['V2.5']].filter(([name]) => name.startsWith('type-'));
  expect(new Set(sizes.map(([, value]) => value))).toEqual(
    new Set(['12px', '14px', '16px', '20px', '32px']),
  );
});

function token(look: Look, name: string): string {
  const value = LOOKS[look].get(name);
  if (value === undefined) throw new Error(`no token --${name}`);
  return value;
}

type Rgba = [number, number, number, number];

function colour(value: string): Rgba {
  if (value === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  throw new Error(`not a colour: ${value}`);
}

/** ``top`` laid over the opaque ``under``. */
function over(top: Rgba, under: Rgba): Rgba {
  const a = top[3];
  return [0, 1, 2].map((i) => (top[i] ?? 0) * a + (under[i] ?? 0) * (1 - a)).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const linear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(ink: Rgba, ground: Rgba): number {
  const [hi, lo] = [luminance(ink), luminance(ground)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** A ground of layered tokens, the bottom one opaque: ``['tab-selected', 'tabs-ground', 'ground']``. */
function ground(look: Look, layers: readonly string[]): Rgba {
  const [bottom, ...rest] = [...layers].reverse().map((name) => colour(token(look, name)));
  if (!bottom) throw new Error('no ground');
  return rest.reduce((under, top) => over(top, under), bottom);
}

const strip = ['tabs-ground', 'ground'];

const PAIRS: [string, string, string[]][] = [
  ['an unselected tab’s label', 'muted', strip],
  ['an unselected tab’s hint', 'placeholder', strip],
  ['the selected tab’s label', 'ink', ['tab-selected', ...strip]],
  ['the selected tab’s hint', 'ink-2', ['tab-selected', ...strip]],
  ['the selected tab’s number', 'on-accent', ['accent']],
  ['a tab’s count', 'ink-2', strip],
  ['a term tip’s text', 'tip-ink', ['tip-ground']],
  ['a term tip’s "?"', 'muted', ['surface']],
  ['the fader’s value bubble', 'tip-ink', ['tip-ground']],
  ['the fader’s stepper value', 'ink', ['stepper-ground']],
  ['the fader’s label', 'ink-2', ['surface']],
  ['the fader’s mark labels and caption', 'muted', ['surface']],
  ['the fader’s refusal', 'critical-ink', ['surface']],
  ['an info note’s text', 'info-text', ['info-soft', 'surface']],
  ['an info note’s point', 'ink', ['info-soft', 'surface']],
  ['a disclosure’s summary', 'ink', ['well']],
  ['a disclosure’s marker', 'accent-text', ['well']],
  ['a disclosure’s body', 'ink-2', ['well']],
];

describe.each(BOTH)('the look of %s', (look) => {
  it.each(PAIRS)('%s is at least 4.5:1 on its ground', (_name, ink, layers) => {
    expect(contrast(colour(token(look, ink)), ground(look, layers))).toBeGreaterThanOrEqual(4.5);
  });
});

const GROUNDS = ['ground', 'surface', 'raised'];

/** The V2.5 look's text on each of its three grounds, and on what is chosen or pressed. */
it.each([
  ...['ink', 'ink-2', 'muted', 'link', 'ok-text', 'critical-ink', 'level-attention'].flatMap(
    (ink) => GROUNDS.map((on): [string, string] => [ink, on]),
  ),
  ['chosen-ink', 'chip-on'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ['ink', 'ghost-hover'],
  ['ink-2', 'row-hover'],
  ['ink', 'selected'],
])('V2.5: --%s on --%s is at least 4.5:1', (ink, on) => {
  expect(contrast(colour(token('V2.5', ink)), ground('V2.5', [on]))).toBeGreaterThanOrEqual(4.5);
});

/** A mark or an edge that says something is at least 3:1 (WCAG 1.4.11). */
it.each(
  ['focus', 'level-attention', 'level-watch', 'accent'].flatMap((mark) =>
    GROUNDS.map((on): [string, string] => [mark, on]),
  ),
)('V2.5: the mark --%s on --%s is at least 3:1', (mark, on) => {
  expect(contrast(colour(token('V2.5', mark)), ground('V2.5', [on]))).toBeGreaterThanOrEqual(3);
});
