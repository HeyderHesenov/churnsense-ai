"""The days the data owns, and the few dates that lie far from them.

One wrong digit puts an invoice in 1970 or in 2062. Were the history measured from the first date
to the last, that one row would make two months of data sixty years long and every figure of "the
last day" would be of a day nobody has lived. So the history is the stretch of days that holds the
rows; a few dates beyond a silence are told apart, and move no figure.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Final

from churnsense.workspace.data_files.contracts import FileName

#: So many days without any row part a few rows from the rest.
SILENCE: Final = timedelta(days=28)
#: So many part any number of rows from more than four times as many.
LONG_SILENCE: Final = timedelta(days=365)
#: A few: at most this share of all the rows that say when something happened, in percent ...
FEW_PERCENT: Final = 5
#: ... and of their own file's rows the same share, or this many.
FEW_ROWS: Final = 2

#: How many rows of each file have something that happened on a day.
Days = Mapping[date, Counter[FileName]]


@dataclass(frozen=True, slots=True)
class _Piece:
    """Days without a silence between them."""

    first: date
    last: date
    rows: Counter[FileName]


def _pieces(days: Days) -> list[_Piece]:
    pieces: list[_Piece] = []
    for day in sorted(days):
        if pieces and day - pieces[-1].last <= SILENCE:
            first, rows = pieces[-1].first, pieces.pop().rows + days[day]
        else:
            first, rows = day, Counter(days[day])
        pieces.append(_Piece(first, day, rows))
    return pieces


def owned(days: Days) -> tuple[date, date] | None:
    """The first and the last day of the stretch that holds the rows.

    It is the piece with the most rows (of equal ones the latest), and every piece beside it that
    is more than a few rows; what lies beyond a long silence has to hold a quarter as many.
    """
    pieces = _pieces(days)
    if not pieces:
        return None
    whole: Counter[FileName] = Counter()
    for piece in pieces:
        whole += piece.rows
    at = max(range(len(pieces)), key=lambda i: (pieces[i].rows.total(), i))
    most = pieces[at].rows.total()

    def belongs(piece: _Piece, silence: timedelta) -> bool:
        if silence > LONG_SILENCE:
            return piece.rows.total() * 4 >= most
        many = piece.rows.total() * 100 > FEW_PERCENT * whole.total()
        return many or any(
            n > FEW_ROWS and n * 100 > FEW_PERCENT * whole[file] for file, n in piece.rows.items()
        )

    first, last = pieces[at].first, pieces[at].last
    for piece in reversed(pieces[:at]):
        if belongs(piece, first - piece.last):
            first = piece.first
    for piece in pieces[at + 1 :]:
        if belongs(piece, piece.first - last):
            last = piece.last
    return first, last


def reached_back(first: date, earlier: Iterable[date]) -> date:
    """``first``, or the earliest of these days that no long silence parts from it."""
    for day in sorted(set(earlier), reverse=True):
        if day < first:
            if first - day > LONG_SILENCE:
                break
            first = day
    return first
