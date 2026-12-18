import { allowEntrance, PAGE_MS, TAB_MS } from './motion';

describe('allowEntrance', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const region = () => document.createElement('div');

  it('opens a region for its window, then closes it', () => {
    const main = region();
    allowEntrance(main, PAGE_MS);
    expect(main.dataset['anim']).toBe('on');
    vi.advanceTimersByTime(PAGE_MS - 1);
    expect(main.dataset['anim']).toBe('on');
    vi.advanceTimersByTime(1);
    expect(main.dataset['anim']).toBe('off');
  });

  it('keeps each region to its own window: a tab panel never reopens the page', () => {
    const main = region();
    const panel = region();
    allowEntrance(main, PAGE_MS);
    vi.advanceTimersByTime(PAGE_MS);
    allowEntrance(panel, TAB_MS);
    expect(panel.dataset['anim']).toBe('on');
    expect(main.dataset['anim']).toBe('off');
    vi.advanceTimersByTime(TAB_MS);
    expect(panel.dataset['anim']).toBe('off');
    expect(main.dataset['anim']).toBe('off');
  });

  it('lets a region opened again close a full window later, not at the first deadline', () => {
    const main = region();
    const panel = region();
    allowEntrance(main, PAGE_MS);
    allowEntrance(panel, TAB_MS);
    vi.advanceTimersByTime(TAB_MS - 100);
    allowEntrance(panel, TAB_MS);
    vi.advanceTimersByTime(100);
    expect(panel.dataset['anim']).toBe('on');
    vi.advanceTimersByTime(PAGE_MS - TAB_MS);
    expect(main.dataset['anim']).toBe('off');
    expect(panel.dataset['anim']).toBe('on');
    vi.advanceTimersByTime(TAB_MS);
    expect(panel.dataset['anim']).toBe('off');
  });

  it('does nothing without a region', () => {
    expect(() => allowEntrance(null, TAB_MS)).not.toThrow();
  });
});
