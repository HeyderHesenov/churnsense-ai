"""Countries by their common English names and codes, to see one written in several ways.

Only to recognise that "UK", "Great Britain" and "GB" are one country. A name that is not here is
still one with the same name in another case. Which spelling is used is the file's own choice: the
one most of its rows have.
"""

from __future__ import annotations

import re
from typing import Final

_NAMES: Final = """
AE ARE United Arab Emirates|UAE
AR ARG Argentina
AT AUT Austria
AU AUS Australia
AZ AZE Azerbaijan
BE BEL Belgium
BG BGR Bulgaria
BR BRA Brazil
CA CAN Canada
CH CHE Switzerland
CL CHL Chile
CN CHN China|People's Republic of China
CO COL Colombia
CY CYP Cyprus
CZ CZE Czech Republic|Czechia
DE DEU Germany|Deutschland
DK DNK Denmark
EE EST Estonia
EG EGY Egypt
ES ESP Spain
FI FIN Finland
FR FRA France
GB GBR United Kingdom|UK|U.K.|Great Britain
GE GEO Georgia
GR GRC Greece
HK HKG Hong Kong
HR HRV Croatia
HU HUN Hungary
ID IDN Indonesia
IE IRL Ireland
IL ISR Israel
IN IND India
IS ISL Iceland
IT ITA Italy
JP JPN Japan
KR KOR South Korea|Republic of Korea|Korea
KZ KAZ Kazakhstan
LT LTU Lithuania
LU LUX Luxembourg
LV LVA Latvia
MT MLT Malta
MX MEX Mexico
MY MYS Malaysia
NG NGA Nigeria
NL NLD Netherlands|The Netherlands|Holland
NO NOR Norway
NZ NZL New Zealand
PE PER Peru
PH PHL Philippines|The Philippines
PL POL Poland
PT PRT Portugal
RO ROU Romania
RS SRB Serbia
RU RUS Russia|Russian Federation
SA SAU Saudi Arabia
SE SWE Sweden
SG SGP Singapore
SI SVN Slovenia
SK SVK Slovakia
TH THA Thailand
TR TUR Turkey|Türkiye|Turkiye
TW TWN Taiwan
UA UKR Ukraine
US USA United States|United States of America|U.S.|U.S.A.|The United States
VN VNM Vietnam|Viet Nam
ZA ZAF South Africa
"""


def _plain(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip()).casefold()


_CODES: Final[dict[str, str]] = {
    _plain(name): line.split(" ", 1)[0]
    for line in _NAMES.strip().splitlines()
    for name in (*line.split(" ", 2)[:2], *line.split(" ", 2)[2].split("|"))
}


def country(text: str) -> str:
    """The same key for every way of writing one country."""
    plain = _plain(text)
    return _CODES.get(plain, plain)
