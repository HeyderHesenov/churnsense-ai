"""The SHA-256 of each clean table as CSV, for the data sets the project uses.

A table that does not hash to its line here is another data set, and nothing is built from it.
"""

from typing import Final

#: The data the site is to show: about 16,000 accounts.
SITE: Final = (777, 4)
#: The small one every CI run generates again.
SMALL: Final = (20261222, 1)

#: By (seed, scale), then by table.
TABLES_SHA256: Final[dict[tuple[int, int], dict[str, str]]] = {
    SITE: {
        "account_events": "9c3de6be5207d5328d73e808c3d249b022e7c7e935be21bed601642338569e43",
        "accounts": "f24e32085bd5888fcc3147e175b188f7d5dbf9e06a4b3baa7e273af70f1922f9",
        "invoices": "6df8af5415e24d22489f64be6baceaf9c1e213e365da88aae48466b10976f80b",
        "nps_surveys": "72f655efc671cd416eea70a542601ddb5f6bbea5012018697201bc49924eb19e",
        "subscriptions": "0158d2377339ede66f4676775801a07ffcf2185370008fca93b8a44821857dd9",
        "support_tickets": "c611f9ab81b959866ccc29e3391b97e1d156f1574f2b09bc203128578de42b42",
        "usage_weekly": "4fc6eeaa0aa8c7eacf4f34eeb4232d0675b8d8e150af1a0a7aaccc514d45cbb2",
    },
    SMALL: {
        "account_events": "cfd3b7c8ca072c131b797aa4921d894c01c6081407d2adb6da5e89f741bc4294",
        "accounts": "bade0a3188af7d7443110c65b46791806e7b695c5993442be1c4db49ff7b43b3",
        "invoices": "094d5a7bf81b50a06828c8a286c096d845035187be2fd0f7be3f1b1941339011",
        "nps_surveys": "a48b131c5ec55e3e714b81990793b250ccc59d84b42b8eecf96b286c1b8eee15",
        "subscriptions": "8360c9dcc6b367ea90a92352254caa003ed79ba4563c5e7e2ef3b8728b3a8697",
        "support_tickets": "461dbd3dd89e94f38a588c5015a8a6f64c65e85026d2de0664606c5b680181df",
        "usage_weekly": "7f81af01743fcf0001718a0491423ef78fe55d498b8d1ea5754f6ad918fa1b36",
    },
}
