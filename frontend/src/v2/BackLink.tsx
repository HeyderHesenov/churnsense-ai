/**
 * The way back at the top of a page reached from another (V2.5, release 1). When the reader
 * came from a page it names, by one step or by several, it is the browser's own Back, so a
 * list is found as it was left: its filters, its page and its place.
 */
import { goBack, Link, opensHere, useCameFrom } from '../app/router';

interface Origin {
  path: string;
  /** The page's name, in the reader's language. */
  label: string;
}

export function BackLink({
  home,
  origins = [],
  className,
}: {
  /** Where it leads a reader who came from anywhere else. */
  home: Origin;
  origins?: readonly Origin[];
  className?: string | undefined;
}) {
  const from = useCameFrom();
  const origin = [home, ...origins].find(({ path }) => from?.split('?', 1)[0] === path);
  const { path, label } = origin ?? home;
  return (
    <Link
      className={className}
      to={origin && from ? from : path}
      onClick={(event) => {
        if (!origin || !opensHere(event)) return;
        event.preventDefault();
        goBack();
      }}
    >
      <span aria-hidden="true">←</span> {label}
    </Link>
  );
}
