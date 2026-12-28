/**
 * Everything of the public demo that the shared V2 pages show, chosen once, here, at the
 * top of a module: the public build gets these parts, every other build ``null``.
 *
 * Vite writes ``V2_PUBLIC`` into the build as a constant, and the bundler folds a
 * top-level choice on it; a check inside a function body is not folded across chunks, and
 * the code it guards would stay in the local preview's build, unused. The shared pages
 * therefore reach the public parts only through ``PUBLIC_PARTS``: in the local build it is
 * ``null`` and nothing below is bundled.
 */
import { releaseOpen } from '../../app/releases';
import { V2_PUBLIC } from '../flag';
import { COPY } from '../profile';
import { About } from './About';
import { PUBLIC_ABOUT, SESSION_COPY } from './copy';
import { firstPlan, OpeningNotice, RefusalText, WorkspaceProblem, WorkspaceSlot } from './Notice';
import { NewSessionButton, PublicRefusalText, publicRefusalOf, SessionProblem } from './Problem';
import { PublicSessionScope } from './Scope';

/** V2.5, release 1: reading opens no workspace, so the pages say when there is one. */
const reading = releaseOpen(1);

export const PUBLIC_PARTS = V2_PUBLIC
  ? {
      about: PUBLIC_ABOUT,
      /** The About page of V2.5, release 1; until it opens, ``pages/HomePage`` with ``about``. */
      About,
      accountTasks: {
        title: SESSION_COPY.tasksTitle,
        subtitle: COPY.accountTasksSubtitle,
        body: reading ? SESSION_COPY.tasksReading : SESSION_COPY.tasksBody,
        show: SESSION_COPY.tasksShow,
      },
      NewSessionButton,
      PublicRefusalText: reading ? RefusalText : PublicRefusalText,
      publicRefusalOf,
      /** The one principal's name in the public demo, told by its role (``personName``). */
      reviewer: SESSION_COPY.reviewer,
      SessionProblem: reading ? WorkspaceProblem : SessionProblem,
      SessionScope: PublicSessionScope,
      ...(reading && { firstPlan, OpeningNotice, WorkspaceSlot }),
    }
  : null;
