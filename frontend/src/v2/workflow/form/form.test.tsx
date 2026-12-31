/** What is entered and not saved: kept for its own form, in memory alone, and asked about. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharactersLeft } from './CharactersLeft';
import {
  forgetForm,
  forgetForms,
  heldFor,
  isUnsaved,
  unsavedOf,
  useField,
  useFormLife,
} from './unsaved';

/** Whether the browser would ask before the tab is closed. */
function asks(): boolean {
  const leaving = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  return leaving.defaultPrevented;
}

let answer: (saved: boolean) => void = () => undefined;

function Form({ name }: { name: string }) {
  const [text, setText] = useField(name, 'text', '');
  const [open, setOpen] = useField(name, 'open', false, false);
  const saving = useFormLife(name);
  return (
    <>
      <textarea aria-label="Words" value={text} onChange={(e) => setText(e.target.value)} />
      <button aria-pressed={open} onClick={() => setOpen(!open)}>
        Open
      </button>
      <button
        onClick={() =>
          saving(
            new Promise((yes, no) => {
              answer = (saved) => (saved ? yes(null) : no(new Error('refused')));
            }),
          )
        }
      >
        Save
      </button>
    </>
  );
}

const words = () => screen.getByRole('textbox', { name: 'Words' });
beforeEach(() => forgetForms());
afterEach(() => vi.restoreAllMocks());

describe('an unsaved form', () => {
  it('has its words again when its page is opened again', async () => {
    const page = render(<Form name="call:a" />);
    await userEvent.type(words(), 'They asked for a discount');
    page.unmount();
    render(<Form name="call:a" />);
    expect(words()).toHaveValue('They asked for a discount');
  });

  it('never shows the words of another form, also when the page only changes its name', async () => {
    const page = render(<Form name="call:a" />);
    await userEvent.type(words(), 'about a');
    page.rerender(<Form name="call:b" />);
    expect(words()).toHaveValue('');
    await userEvent.type(words(), 'about b');
    page.rerender(<Form name="call:a" />);
    expect(words()).toHaveValue('about a');
  });

  it('is empty once saved or given up, and all of them once the workspace is another', async () => {
    render(<Form name="call:a" />);
    await userEvent.type(words(), 'one');
    act(() => forgetForm('call:b'));
    expect(words()).toHaveValue('one');
    act(() => forgetForm('call:a'));
    expect(words()).toHaveValue('');
    await userEvent.type(words(), 'two');
    act(() => forgetForms());
    expect(words()).toHaveValue('');
    expect(isUnsaved('call:a')).toBe(false);
  });

  it('writes nothing into the address or the browser, and sends nothing', async () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    const kept = vi.spyOn(Storage.prototype, 'setItem');
    const [address, state] = [window.location.href, JSON.stringify(window.history.state)];
    const page = render(<Form name="call:a" />);
    await userEvent.type(words(), 'private');
    page.unmount();
    expect(sent).not.toHaveBeenCalled();
    expect(kept).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
    expect(JSON.stringify(window.history.state)).toBe(state);
    expect(document.cookie).toBe('');
  });

  it('has the browser ask before the tab is closed, only while something is entered', async () => {
    render(<Form name="call:a" />);
    expect(asks()).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(asks()).toBe(false); // open, and nothing entered
    await userEvent.type(words(), 'x');
    expect(asks()).toBe(true);
    await userEvent.clear(words());
    expect(asks()).toBe(false);
    await userEvent.type(words(), 'x');
    act(() => forgetForm('call:a'));
    expect(asks()).toBe(false);
  });

  it('does not stand open on return when nothing was entered', async () => {
    const page = render(<Form name="call:a" />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true');
    page.unmount();
    render(<Form name="call:a" />);
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    [true, false],
    [false, true],
  ])('left while being sent: saved is %s, so it is still there: %s', async (saved, there) => {
    const page = render(<Form name="call:a" />);
    await userEvent.type(words(), 'on its way');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    page.unmount();
    expect(isUnsaved('call:a')).toBe(true);
    await act(async () => {
      answer(saved);
      await Promise.resolve();
    });
    expect(isUnsaved('call:a')).toBe(there);
  });

  it('is found by the beginning of its name', async () => {
    render(<Form name="plan:DEMO-7" />);
    expect(unsavedOf('plan:')).toBeNull();
    await userEvent.type(words(), 'x');
    expect(unsavedOf('plan:')).toBe('DEMO-7');
    expect(unsavedOf('call:')).toBeNull();
  });

  it('holds what it does not show until the workspace is another', () => {
    const ids = heldFor('saves:a', 'ids', () => new Map<string, string>());
    expect(heldFor('saves:a', 'ids', () => new Map())).toBe(ids);
    expect(asks()).toBe(false);
    forgetForms();
    expect(heldFor('saves:a', 'ids', () => new Map())).not.toBe(ids);
  });
});

describe('the characters left', () => {
  const at = (length: number) => 'x'.repeat(length);
  const said = () => screen.getByRole('status').textContent;

  it('are told in the last 100, and counted at each letter', () => {
    const { container, rerender } = render(<CharactersLeft text={at(399)} max={500} />);
    expect(container).toHaveTextContent('');
    rerender(<CharactersLeft text={at(400)} max={500} />);
    expect(screen.getByText('100 characters left')).toBeVisible();
    rerender(<CharactersLeft text={at(499)} max={500} />);
    expect(screen.getByText('1 character left')).toBeVisible();
    rerender(<CharactersLeft text={at(500)} max={500} />);
    expect(screen.getByText('0 characters left')).toBeVisible();
  });

  it('are read out when the limit is near and when it is reached, not in between', () => {
    const { rerender } = render(<CharactersLeft text="" max={500} />);
    const heard: (string | null)[] = [];
    for (let length = 390; length <= 500; length += 1) {
      rerender(<CharactersLeft text={at(length)} max={500} />);
      if (said() !== heard.at(-1)) heard.push(said());
    }
    expect(heard).toEqual([
      '',
      'The text is close to its limit of 500 characters.',
      'The text has reached its limit of 500 characters.',
    ]);
  });

  it('of a short field are told in its last fifth', () => {
    const { container, rerender } = render(<CharactersLeft text={at(95)} max={120} />);
    expect(container).toHaveTextContent('');
    rerender(<CharactersLeft text={at(96)} max={120} />);
    expect(screen.getByText('24 characters left')).toBeVisible();
  });
});
