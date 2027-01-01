/**
 * What the page holds while it is open, and nowhere else: the files, the reader's mappings and
 * choices, and the server's last answer. The server remembers nothing, so every change sends
 * the files again; a check still on its way is abandoned first, and an answer that comes late is
 * never shown. The seven example files and the reader's own are never held together.
 */
import { useEffect, useRef, useState } from 'react';
import {
  checkExample,
  checkFiles,
  type Choices,
  type FileName,
  type FileReport,
  type FilesCheck,
  type FilesRequest,
  type Pairs,
} from '../../api';
import { draftOf, mappingPairs, statusPairs, type Draft, type StatusRow } from '../dataHub/Mapping';
import { REQUIRED_FILES, withFiles, type Said } from './seven';

interface Setup extends FilesRequest {
  example: boolean;
}

/** A report that could say which columns the file has. */
type Reading = FileReport & {
  mapping: NonNullable<FileReport['mapping']>;
  columns: NonNullable<FileReport['columns']>;
};

interface State {
  setup: Setup;
  answer: FilesCheck | null;
  /** What ``answer`` was worked out from. */
  answered: Setup | null;
  /** The last report of each file that could be read: a refused mapping leaves it in place. */
  readings: Readonly<Partial<Record<FileName, Reading>>>;
  drafts: Readonly<Partial<Record<FileName, Draft>>>;
  statusRows: StatusRow[];
  busy: boolean;
  failure: { error: unknown; setup: Setup } | null;
  said: Said[];
}

const NO_CHOICE: Choices = { date_order: null, negative_amounts: null };
const EMPTY: Setup = { example: false, files: {}, mappings: {}, statuses: [], choices: NO_CHOICE };
const NOTHING: State = {
  setup: EMPTY,
  answer: null,
  answered: null,
  readings: {},
  drafts: {},
  statusRows: [],
  busy: false,
  failure: null,
  said: [],
};

const isReading = (report: FileReport): report is Reading =>
  report.mapping !== null && report.columns !== null;

/** ``from`` without the keys in ``names``. */
function without<T>(from: Readonly<Partial<Record<FileName, T>>>, names: readonly FileName[]) {
  const kept = Object.entries(from).filter(([name]) => !names.some((each) => each === name));
  return Object.fromEntries(kept) as Partial<Record<FileName, T>>;
}

const complete = ({ example, files }: Setup) =>
  example || REQUIRED_FILES.every((name) => files[name] !== undefined);

/** ``state`` once the server has answered for ``setup``. */
function answeredBy(state: State, setup: Setup, answer: FilesCheck): State {
  const read = answer.files.filter(isReading);
  const byFile = <T>(of: (report: Reading) => T) =>
    Object.fromEntries(read.map((report) => [report.file, of(report)]));
  return {
    ...state,
    answer,
    answered: setup,
    readings: { ...state.readings, ...byFile((report) => report) },
    drafts: { ...state.drafts, ...byFile(draftOf) },
    busy: false,
    failure: null,
  };
}

export function useFilesCheck() {
  const [state, setState] = useState(NOTHING);
  const inFlight = useRef<AbortController | null>(null);

  const abandon = () => {
    inFlight.current?.abort();
    inFlight.current = null;
  };
  // Leaving the page abandons a check still on its way.
  useEffect(() => abandon, []);

  /** ``next`` is what the page shows from now on; its files are sent once both needed are here. */
  const send = async (next: State) => {
    abandon();
    const { setup } = next;
    if (!complete(setup)) {
      setState({ ...next, busy: false, failure: null });
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setState({ ...next, busy: true, failure: null });
    try {
      const answer = await (setup.example
        ? checkExample(setup.choices, controller.signal)
        : checkFiles(setup, controller.signal));
      if (controller.signal.aborted) return;
      setState((now) => answeredBy(now, setup, answer));
    } catch (error) {
      if (controller.signal.aborted) return;
      // What is still on the page is what the last answer was worked out from.
      setState((now) => ({
        ...now,
        setup: now.answered ?? now.setup,
        busy: false,
        failure: { error, setup },
      }));
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  };

  /** Other files: the old answer is not about them, so it goes at once. */
  const fresh = (setup: Setup, said: Said[], gone: readonly FileName[] = []): State => ({
    ...state,
    setup,
    answer: null,
    answered: null,
    readings: without(state.readings, gone),
    drafts: without(state.drafts, gone),
    statusRows: gone.includes('invoices') ? [] : state.statusRows,
    said,
  });

  return {
    ...state,
    example: state.setup.example,
    files: state.setup.files,
    choices: state.setup.choices,

    add: (chosen: readonly File[], as?: FileName) => {
      const from = state.setup.example ? NOTHING : state;
      const { files, added, said } = withFiles(from.setup.files, chosen, as);
      if (added.length === 0) {
        setState((now) => ({ ...now, said }));
        return;
      }
      const closed: Said[] = state.setup.example ? [{ kind: 'example_closed' }] : [];
      const setup: Setup = {
        ...from.setup,
        files,
        mappings: without(from.setup.mappings, added),
        statuses: added.includes('invoices') ? [] : from.setup.statuses,
      };
      const next = fresh(setup, [...closed, ...said], added);
      void send(state.setup.example ? { ...next, readings: {}, drafts: {}, statusRows: [] } : next);
    },

    remove: (name: FileName) => {
      const { files, mappings, statuses, choices } = state.setup;
      const setup: Setup = {
        example: false,
        files: without(files, [name]),
        mappings: without(mappings, [name]),
        statuses: name === 'invoices' ? [] : statuses,
        choices,
      };
      void send(fresh(setup, [{ kind: 'removed', file: name }], [name]));
    },

    takeExample: () => {
      const own = Object.keys(state.setup.files).length > 0;
      void send({
        ...NOTHING,
        setup: { ...EMPTY, example: true },
        said: own ? [{ kind: 'own_let_go' }] : [],
      });
    },

    choose: (choice: Partial<Choices>) => {
      const { setup } = state;
      void send({ ...state, setup: { ...setup, choices: { ...setup.choices, ...choice } } });
    },

    draft: (name: FileName, draft: Draft) => {
      setState((now) => ({ ...now, drafts: { ...now.drafts, [name]: draft } }));
    },
    translate: (statusRows: StatusRow[]) => {
      setState((now) => ({ ...now, statusRows }));
    },
    /** The files again, this one read with the reader's mapping. */
    map: (name: FileName) => {
      const reading = state.readings[name];
      if (!reading) return;
      const { setup } = state;
      const pairs: Pairs = mappingPairs(reading, state.drafts[name] ?? {});
      void send({
        ...state,
        setup: {
          ...setup,
          mappings: { ...setup.mappings, [name]: pairs },
          statuses: name === 'invoices' ? statusPairs(state.statusRows) : setup.statuses,
        },
      });
    },

    retry: () => {
      if (state.failure) void send({ ...state, setup: state.failure.setup });
    },

    discard: () => {
      abandon();
      setState(NOTHING);
    },
  };
}

export type FilesState = ReturnType<typeof useFilesCheck>;
