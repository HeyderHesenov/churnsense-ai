/**
 * What a person has entered into a form and not saved yet (V2.5, release 1). It is kept while
 * the tab is open, so a page left by mistake has it in its form again.
 *
 * - **In this tab's memory only.** The words may be about a person: they are written neither
 *   into the address nor into the browser's storage, and nothing is sent before it is saved.
 * - **Each form has a name of its own** (``call:<task>``), so the words of one task never
 *   stand in the form of another.
 * - **It goes** when the form is saved or given up (``forgetForm``), and all of it when the
 *   visitor's workspace is ended or replaced (``forgetForms``).
 * - **Closing or reloading the tab** would lose it, so the browser then asks, in its own
 *   words; and only while something entered is not saved.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

interface Entry {
  value: unknown;
  /** Entered by the person, and so worth keeping; not, say, that the form stands open. */
  entered: boolean;
}

const forms = new Map<string, Map<string, Entry>>();
const listeners = new Set<() => void>();

const isEntered = (fields: ReadonlyMap<string, Entry>) =>
  [...fields.values()].some(({ entered }) => entered);

/** Whether something is entered in ``form`` and not saved. */
export const isUnsaved = (form: string): boolean => isEntered(forms.get(form) ?? new Map());

/** The rest of the name of a form beginning with ``prefix`` that is not saved, if there is one. */
export function unsavedOf(prefix: string): string | null {
  const name = [...forms.keys()].find((form) => form.startsWith(prefix) && isUnsaved(form));
  return name?.slice(prefix.length) ?? null;
}

/** The browser then asks whether to leave; what it says is its own. */
const ask = (event: BeforeUnloadEvent) => event.preventDefault();

function changed(): void {
  // Only while there is something to lose: a page with this listener is not kept for Back.
  if ([...forms.values()].some(isEntered)) window.addEventListener('beforeunload', ask);
  else window.removeEventListener('beforeunload', ask);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function put(form: string, name: string, entry: Entry | null): void {
  const fields = forms.get(form) ?? new Map<string, Entry>();
  if (entry) fields.set(name, entry);
  else fields.delete(name);
  if (fields.size > 0) forms.set(form, fields);
  else forms.delete(form);
}

/** ``form`` is saved or given up. */
export function forgetForm(form: string): void {
  if (forms.delete(form)) changed();
}

/** The workspace the forms were about is no longer the visitor's. */
export function forgetForms(): void {
  forms.clear();
  changed();
}

/**
 * As ``useState``, but kept under the form's name. ``initial`` is what the form offers until
 * the person enters something else; what is offered is never "entered".
 */
export function useField<T>(
  form: string,
  name: string,
  initial: T,
  entered = true,
): [value: T, set: (value: T, entered?: boolean) => void] {
  const entry = useSyncExternalStore(subscribe, () => forms.get(form)?.get(name));
  const set = (value: T, mine = entered) => {
    put(form, name, Object.is(value, initial) ? null : { value, entered: mine });
    changed();
  };
  return [entry ? (entry.value as T) : initial, set];
}

/** Something a form needs to remember and does not show: the same object until it is forgotten. */
export function heldFor<T extends object>(form: string, name: string, make: () => T): T {
  const held = forms.get(form)?.get(name);
  if (held) return held.value as T;
  const value = make();
  put(form, name, { value, entered: false });
  return value;
}

/**
 * The life of ``form`` on a page. Left with nothing entered, it is not kept open. The function
 * returned forgets it once ``saving`` is answered, also when the page was left before that:
 * React Query then no longer calls what the page asked it to.
 */
export function useFormLife(form: string): (saving: Promise<unknown>) => void {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (!isUnsaved(form)) forgetForm(form);
    };
  }, [form]);
  return useCallback(
    (saving) => {
      const saved = () => {
        if (!here.current) forgetForm(form);
      };
      saving.then(saved, () => undefined);
    },
    [form],
  );
}
