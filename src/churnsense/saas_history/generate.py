"""ChurnSense V2.5: a synthetic history of a B2B SaaS company in seven tables (saas_history.v2).

Accounts sign up (some through a free trial), pay in advance, change size, leave and sometimes
come back. **Everything is generated: no row describes a real company or person**, and the
relations in it were written here, not observed.

208 weeks are simulated and only the last 104 are exported, so accounts that were already
customers at the start are survivors, as in a real export. Usage, satisfaction and unmeasured
factors are hidden states; the exported tables show only their noisy traces. The hidden states
go to ``truth/``, and ``raw/`` holds the clean tables with logged defects: neither is ever an
input of a model, a part of an image or an answer of the API (tests/test_saas_history.py).

    python -m churnsense.saas_history.generate OUT_DIR [--seed 20261222] [--scale 4] [--no-memory]

The same seed and library versions give the same files, byte for byte
(``churnsense.saas_history.expected`` has their hashes). So the order of the random draws is
part of the data: a line that draws may not be moved, added or taken out.
"""

import argparse
import calendar
import json
from pathlib import Path

import numpy as np
import pandas as pd

VERSION = "saas_history.v2"
WEEKS, SHOWN = 208, 104
START = np.datetime64("2022-10-31")  # a Monday; the export starts 104 weeks later


def D(w, d=0):
    return START + np.timedelta64(int(w) * 7 + int(d), "D")


WIN0, AS_OF = D(WEEKS - SHOWN), D(WEEKS) - np.timedelta64(1, "D")
SEG = ["SMB", "Mid-Market", "Enterprise"]
IND = [
    "Software",
    "Healthcare",
    "Financial services",
    "Retail",
    "Manufacturing",
    "Education",
    "Logistics",
    "Media",
]
PLANS = ["Starter", "Growth", "Scale"]
SEAT_CENTS = np.array([2900, 4900, 7900])
CUR = [("US", "USD"), ("GB", "GBP"), ("DE", "EUR"), ("FR", "EUR"), ("NL", "EUR"), ("CA", "USD")]


def sig(x):
    return 1 / (1 + np.exp(-x))


PILOT = 104 + 44
PRICE_WEEK = 104 + 66  # list prices rise for older accounts from here on


def simulate(seed, memory=True, scale=1):
    r = np.random.default_rng(seed)
    n = 5000 * scale
    wk = np.arange(1, WEEKS - 2)
    mon0 = np.array([D(x).astype(object).month for x in wk])  # growing, seasonal sign-ups
    pw = (1 + 0.5 * wk / WEEKS) * np.select(
        [mon0 == 12, mon0 == 8, np.isin(mon0, (1, 9))], [0.6, 0.75, 1.25], 1.0
    )
    join = np.concatenate(
        [np.zeros(700 * scale, int), np.sort(r.choice(wk, 4300 * scale, p=pw / pw.sum()))]
    )
    seg = r.choice(3, n, p=[0.62, 0.28, 0.10])
    ind = r.integers(0, len(IND), n)
    geo = r.choice(len(CUR), n, p=[0.5, 0.14, 0.12, 0.08, 0.06, 0.10])
    chan = r.choice(4, n, p=[0.35, 0.25, 0.25, 0.15])  # inbound, outbound, partner, paid ads
    annual = r.random(n) < np.array([0.35, 0.75, 0.95])[seg]
    card = r.random(n) < np.array([0.85, 0.35, 0.05])[seg]
    seats = np.maximum(2, np.round(np.exp(r.normal(np.array([2.3, 4.3, 6.2])[seg], 0.55)))).astype(
        int
    )
    plan = np.clip(seg + r.choice([-1, 0, 1], n, p=[0.2, 0.6, 0.2]), 0, 2)
    disc = r.choice([0, 0.1, 0.2], n, p=[0.6, 0.25, 0.15])
    addon = r.random(n) < np.array([0.12, 0.3, 0.5])[seg]
    fit = r.normal(-0.35 * (chan == 3) + 0.2 * (chan == 2), 0.5, n)  # hidden product fit
    # Habit: some healthy accounts simply use little, some use a lot. It moves the usage level and
    # never the churn risk, so a low level alone says little and a fall from the account's own level says more.
    habit, habit_f = r.normal(0, 1.2, n), r.normal(0, 1.0, n)
    frail = r.normal(0, 0.65, n)  # hidden, never leaves a trace
    price_sens = r.random(n)
    eng = fit - 1 + r.normal(0, 0.3, n)
    sat = np.zeros(n)
    mu = fit.copy()
    alive = np.zeros(n, bool)
    end = np.full(n, WEEKS + 1)
    cause = np.array([""] * n, dtype=object)
    onset = np.full(n, -1)
    onset_why = np.array([""] * n, dtype=object)
    pend = np.full(n, -1)
    pend_why = np.array([""] * n, dtype=object)
    hist = np.zeros((n, WEEKS), np.float32)
    shist = np.zeros((n, WEEKS), np.float32)
    rec_after = np.full(n, 9999)
    false_alarms = np.zeros(n, int)
    boost = np.zeros(n)
    priced = np.zeros(n, bool)
    dun = np.full(n, -1)
    noticed = np.full(n, -1)
    sess_rate = np.exp(r.normal(1.6, 0.3, n))
    act_rate = np.exp(r.normal(2.6, 0.4, n))
    api = r.random(n) < 0.4
    nosdk = r.random(n) < 0.03  # tracking never installed
    offs = r.integers(0, 7, n)
    signup = np.array([D(j, o) for j, o in zip(join, offs, strict=False)])
    trial = (join > 0) & (r.random(n) < np.array([0.6, 0.4, 0.15])[seg])
    tw = np.where(trial, r.choice([2, 4], n, p=[0.6, 0.4]), 0)
    paid_w = join + tw
    billday = signup + (tw * 7).astype("timedelta64[D]")
    since = billday.copy()
    paying = np.zeros(n, bool)
    converted = np.ones(n, bool)
    ret = np.full(n, -1)
    wob = np.zeros(n)
    pilot = np.full(n, -1)
    churns = []
    if not memory:
        habit[:] = 0
        habit_f[:] = 0
    T = {k: [] for k in ("subs", "inv", "use", "tic", "srv", "ev")}

    def cur_mrr(i):
        return round(seats[i] * SEAT_CENTS[plan[i]] * (1 - disc[i]) * (1.09 if priced[i] else 1))

    sub = {}  # open core version / addon

    def open_core(i, day, why):
        sub[i] = {
            "account": i,
            "product": "core",
            "plan": PLANS[plan[i]],
            "seats": int(seats[i]),
            "cents": cur_mrr(i),
            "started": day,
            "ended": None,
            "change": why,
            "end_reason": None,
            "cancel": None,
        }

    def close_core(i, day, why, cancel=None):
        s = sub.pop(i)
        s.update(ended=day, end_reason=why, cancel=cancel)
        T["subs"].append(s)

    addons = {}
    outage = {104 + 21: 0.5, 104 + 58: 0.35, 104 + 83: 0.4}

    def macro(w):
        return np.where(ind == 3, 1.3 * ((w > 104 + 34) & (w < 104 + 62)), 0.0)  # retail downturn

    prev_users = np.zeros((n, WEEKS), np.float32)
    calls_last = np.full(n, -99)

    # ``bill`` reads ``eng`` as it is when it is called: the loop below binds a new array each week.
    def start(i, day, why, w):  # first or returning paid day: bill in advance
        paying[i] = True
        open_core(i, day, why)
        if addon[i] and why != "reactivated":
            addons[i] = {
                "account": i,
                "product": "analytics_addon",
                "plan": "Add-on",
                "seats": None,
                "cents": int(max(1900, cur_mrr(i) * 0.15)),
                "started": day,
                "ended": None,
                "change": "new",
                "end_reason": None,
                "cancel": None,
            }
        bill(i, day, w)

    def bill(i, day, w):
        m = cur_mrr(i) + (addons[i]["cents"] if i in addons else 0)
        amt = m * (12 if annual[i] else 1)
        st, paid, att = (
            "paid",
            day if card[i] else day + np.timedelta64(int(max(1, r.normal(24, 9))), "D"),
            1,
        )
        if r.random() < (0.055 if card[i] else 0.018):
            if r.random() < sig(1.35 + 0.5 * eng[i]):
                paid = day + np.timedelta64(int(r.integers(4, 26)), "D")
                att = int(r.integers(2, 5))
            else:
                st, paid, att = "failed", None, 4
                dun[i] = w
        T["inv"].append(
            (i, day, day + np.timedelta64(0 if card[i] else 30, "D"), paid, amt, st, att)
        )

    def leave(i, day, why, said, w):
        end[i] = w
        cause[i] = why
        alive[i] = paying[i] = False
        dun[i] = -1
        close_core(i, day, "canceled", said)
        churns.append((i, day, why))
        if i in addons:
            a = addons.pop(i)
            a.update(ended=day, end_reason="canceled")
            T["subs"].append(a)
        if r.random() < 0.07:
            ret[i] = w + r.integers(6, 40)

    for w in range(WEEKS):
        for i in np.flatnonzero(join == w):
            alive[i] = True
            if trial[i]:
                sub[i] = {
                    "account": i,
                    "product": "core",
                    "plan": "Trial",
                    "seats": int(seats[i]),
                    "cents": 0,
                    "started": signup[i],
                    "ended": None,
                    "change": "trial",
                    "end_reason": None,
                    "cancel": None,
                }
        for i in np.flatnonzero((paid_w == w) & alive):
            if trial[i]:
                ok = r.random() < sig(0.1 + 1.1 * eng[i] + np.array([-0.6, 0.3, 1.2])[seg[i]] + 0.6)
                close_core(i, billday[i], "converted" if ok else "trial_expired")
                if not ok:
                    alive[i] = False
                    end[i] = w
                    converted[i] = False
                    continue
            start(i, billday[i], "new", w)
        for i in np.flatnonzero(ret == w):  # some customers come back
            alive[i] = True
            end[i] = WEEKS + 1
            cause[i] = ""
            onset[i] = pend[i] = -1
            eng[i] = fit[i] - 0.2
            sat[i] = 0
            boost[i] = 0
            billday[i] = D(w, offs[i])
            start(i, billday[i], "reactivated", w)
        ten = w - join
        A = alive
        # hidden dynamics -------------------------------------------------------------
        start_pend = (
            A
            & (onset < 0)
            & (pend < 0)
            & (r.random(n) < 0.0028 * (1 + 1.6 * np.exp(-ten / 26)) * np.exp(-0.55 * fit))
        )
        pend[start_pend] = w
        pend_why[start_pend] = "value_loss"
        champ = A & (ten > 8) & (r.random(n) < 0.0042)
        for i in np.flatnonzero(champ):
            if r.random() < 0.75:
                T["ev"].append((i, D(w, r.integers(0, 7)), "primary_contact_changed"))
            if onset[i] < 0 and pend[i] < 0 and r.random() < 0.5:
                pend[i] = w + r.integers(2, 9)
                pend_why[i] = "champion_left"
        go = A & (pend == w) & (onset < 0)
        onset[go] = w
        onset_why[go] = pend_why[go]
        # a slide takes ~14 weeks; four in ten are false alarms that recover on their own;
        # who stays through a long slump slowly settles into a new normal
        back = A & (onset >= 0) & (w - onset == rec_after)
        onset[back] = -1
        false_alarms[back] += 1
        rec_after = np.where(
            go, np.where(r.random(n) < 0.40, r.integers(8, 19, n), 9999), rec_after
        )
        fall = np.where(
            onset >= 0,
            np.clip((w - onset) / 14, 0, 1) * 2.3 * np.exp(-np.maximum(w - onset - 30, 0) / 45),
            0,
        )
        boost *= 0.9
        mu = fit - fall + boost
        eng = np.where(A, eng + 0.13 * (mu - eng) + r.normal(0, 0.13, n), eng)
        # tickets ---------------------------------------------------------------------
        young = ten < 20
        lam = 0.035 * np.sqrt(seats) * (1 + 1.6 * young) * (1 + 0.5 * (sat < -0.6))
        if w in outage:
            lam = lam + outage[w]
        k = np.where(A, r.poisson(np.minimum(lam, 6)), 0)
        backlog = 1.9 if 104 + 40 <= w <= 104 + 52 else 1.0  # understaffed support quarter
        ds = np.zeros(n)
        for i in np.flatnonzero(k):
            for _ in range(k[i]):
                pr = r.choice(3, p=[0.5, 0.35, 0.15])
                hrs = float(np.exp(r.normal([3.6, 3.2, 2.6][pr], 0.95)) * backlog)
                slow = hrs > 72
                ds[i] += (
                    0.02 if young[i] else (-0.36 if slow else 0.03)
                )  # sign depends on tenure and speed
                if young[i]:
                    eng[i] += 0.015  # early questions = onboarding work
                day = D(w, r.choice(7, p=[0.19, 0.19, 0.18, 0.18, 0.16, 0.05, 0.05]))
                at = day.astype("datetime64[m]") + np.timedelta64(
                    int(r.integers(7 * 60, 19 * 60)), "m"
                )
                cat = (
                    "outage"
                    if (w in outage and r.random() < 0.6)
                    else r.choice(
                        ["how_to", "bug", "billing", "integration"],
                        p=[0.55, 0.2, 0.1, 0.15] if young[i] else [0.25, 0.4, 0.15, 0.2],
                    )
                )
                cs = None
                if r.random() < 0.3:
                    cs = int(
                        np.clip(round(4.3 - 1.4 * slow + 0.4 * sat[i] + r.normal(0, 0.8)), 1, 5)
                    )
                T["tic"].append(
                    (i, at, hrs * r.uniform(0.05, 0.3), hrs, cat, ["low", "normal", "high"][pr], cs)
                )
        sat = np.where(A, 0.95 * sat + np.maximum(ds, -1.0), sat)
        if w in outage:
            sat = sat - outage[w] * 0.5 * A
        # usage -----------------------------------------------------------------------
        mon = D(w).astype(object).month
        day = D(w).astype(object).day
        season = 0.55 if (mon == 12 and day >= 19) else 0.84 if mon == 8 else 1.0
        season = np.where(ind == 5, season * (0.6 if mon in (7, 8) else 1.0), season)
        wob = 0.7 * wob + r.normal(0, 0.2, n)  # good and bad weeks come in runs
        cover = sig(0.75 + 1.05 * eng + habit + wob) * season
        users = np.where(A, r.binomial(np.maximum(seats, 1), np.clip(cover, 0, 0.98)), 0)
        prev_users[:, w] = users
        hist[:, w] = eng
        shist[:, w] = sat
        noise = r.gamma(12, 1 / 12, n)
        sess = r.poisson(users * sess_rate * noise * np.exp(0.12 * eng))
        acts = r.poisson(users * act_rate * noise * np.exp(0.3 * eng))
        apic = np.where(
            api,
            r.poisson(
                np.maximum(users, 0.3) * 40 * np.exp(r.normal(0, 0.25, n)) * np.exp(0.1 * eng)
            ),
            0,
        )  # automations keep running
        feats = np.where(
            users > 0, 1 + r.binomial(11, sig(-0.4 + 0.7 * eng + 0.5 * habit + 0.7 * habit_f)), 0
        )
        if w >= WEEKS - SHOWN:
            lost = r.random(n) < (0.35 if w in (104 + 31, 104 + 32) else 0.004)  # tracking incident
            idx = np.flatnonzero(A & ~nosdk & ~lost)
            T["use"].append(
                pd.DataFrame(
                    {
                        "a": idx,
                        "week_start": D(w),
                        "active_users": users[idx],
                        "sessions": sess[idx],
                        "key_actions": acts[idx],
                        "api_calls": apic[idx],
                        "features_used": feats[idx],
                    }
                )
            )
        # success team: calls accounts that look worse, so calls and churn go together --------
        base = prev_users[:, max(0, w - 10) : max(1, w - 4)].mean(1)
        drop = 1 - users / np.maximum(base, 1)
        pc = np.array([0.004, 0.018, 0.035])[seg] * (1 + 14 * ((drop > 0.25) & (ten > 12)))
        call = A & paying & (r.random(n) < pc) & (w - calls_last > 5)
        if w == PILOT:  # randomised pilot: a coin decides, not the risk
            g = r.permutation(np.flatnonzero(A & paying))[: 2400 * scale]
            pilot[g] = np.arange(len(g)) % 2
            for i in g:
                T["ev"].append(
                    (i, D(w), "pilot_assigned_calls" if pilot[i] else "pilot_assigned_no_calls")
                )
        if PILOT <= w < PILOT + 24 and (w - PILOT) % 4 == 0:
            call |= A & paying & (pilot == 1)
        for i in np.flatnonzero(call):
            T["ev"].append((i, D(w, r.integers(0, 5)), "success_call"))
        boost += call * 0.9
        sat += call * 0.12
        calls_last[call] = w  # a call truly helps a little
        # quarterly survey: unhappy or idle accounts answer less ----------------------
        for i in np.flatnonzero(A & (ten > 6) & ((w + np.arange(n)) % 13 == 0)):
            sent = D(w, 1)
            ans = r.random() < sig(-0.7 + 0.75 * eng[i] + 0.35 * sat[i])
            T["srv"].append(
                (
                    i,
                    sent,
                    sent + np.timedelta64(int(r.integers(0, 10)), "D") if ans else None,
                    int(np.clip(round(7.7 + 1.1 * eng[i] + 1.1 * sat[i] + r.normal(0, 2.2)), 0, 10))
                    if ans
                    else None,
                )
            )
        # price rise: accounts older than a year get a notice, in waves over eight weeks; it
        # applies from their first bill at least five weeks later
        for i in np.flatnonzero(
            A & paying & (noticed < 0) & (ten > 52) & (w >= PRICE_WEEK + np.arange(n) % 8)
        ):
            noticed[i] = w
            T["ev"].append((i, D(w, 1), "price_increase_notice"))
        # billing ---------------------------------------------------------------------
        for i in np.flatnonzero(A & paying & (paid_w < w)):
            b = billday[i].astype(object)
            hit = None
            for d in range(7):
                x = D(w, d).astype(object)
                if x.day == min(b.day, calendar.monthrange(x.year, x.month)[1]):
                    hit = x
            if dun[i] >= 0 and w - dun[i] >= 4:  # four weeks unpaid
                leave(i, D(w, 2), "payment_failure", "payment_failure", w)
                continue
            if hit is None or np.datetime64(hit, "D") <= billday[i]:
                continue
            hitd = np.datetime64(hit, "D")
            anniv = hit.month == b.month
            due_now = (not annual[i]) or anniv
            grow = users[i] / max(seats[i], 1) / season[i] > 0.72 and dun[i] < 0
            if not due_now:  # annual accounts add seats mid-term, billed pro rata
                if grow and r.random() < 0.085:
                    old = cur_mrr(i)
                    seats[i] = int(np.ceil(seats[i] * r.uniform(1.06, 1.25)))
                    left = (b.month - hit.month) % 12
                    close_core(i, hitd, "changed")
                    open_core(i, hitd, "expansion")
                    T["inv"].append(
                        (
                            i,
                            hitd,
                            hitd + np.timedelta64(30, "D"),
                            hitd + np.timedelta64(int(max(1, r.normal(24, 9))), "D"),
                            (cur_mrr(i) - old) * left,
                            "paid",
                            1,
                        )
                    )
                continue
            lo = max(join[i], w - 16)
            E = hist[i, lo : max(lo + 1, w - 3)].mean()
            S = shist[i, max(join[i], w - 8) : w + 1].mean()
            rise = noticed[i] >= 0 and w - noticed[i] >= 5 and not priced[i]
            if rise:
                priced[i] = True
            fell = max(fit[i] - E, 0)  # fall from the account's own level
            low = 0.55 * max(-fit[i], 0) + 1.9 * fell
            if not memory:
                low = 0.9 - 1.6 * eng[i]
            bad = (
                low
                - 0.35 * max(fit[i], 0)
                - 1.0 * S
                - 0.45 * min(np.log1p(ten[i] / 52), 1.3)
                + frail[i]
                + macro(w)[i]
                + (1.5 * price_sens[i] * (E < 0.2) if rise else 0)
            )
            bad += 0.5 * (not annual[i]) * (ten[i] < 20) * (E < -0.6)  # failed onboarding
            p = sig(
                (np.array([-2.15, -2.55, -3.75]) if annual[i] else np.array([-4.75, -5.1, -5.5]))[
                    seg[i]
                ]
                + bad
            )
            if r.random() < p:
                parts = {
                    "low_adoption": low,
                    "support_experience": 0.95 * max(-S, 0),
                    "too_expensive": (1.5 * price_sens[i] * (E < 0.2) if rise else 0) + 0.15,
                    "budget_cut": macro(w)[i] + 0.1,
                    "switched_to_competitor": max(frail[i], 0) * 0.7 + 0.1,
                }
                true = max(parts, key=parts.get)
                said = (
                    true
                    if r.random() < 0.6
                    else r.choice(["too_expensive", "budget_cut", "low_adoption", "other"])
                )
                if r.random() < 0.22:
                    said = None
                leave(i, hitd, true, said, w)
                continue
            use = users[i] / max(seats[i], 1) / (season[i] if np.ndim(season) else season)
            ch = None
            if use > 0.72 and r.random() < (0.6 if annual[i] else 0.08):
                seats[i] = int(np.ceil(seats[i] * r.uniform(1.08, 1.35)))
                ch = "expansion"
            elif use < 0.40 and seats[i] > 3 and r.random() < (0.5 if annual[i] else 0.08):
                seats[i] = max(2, int(seats[i] * r.uniform(0.6, 0.9)))
                ch = "contraction"
            elif eng[i] > 0.9 and plan[i] < 2 and r.random() < (0.12 if annual[i] else 0.015):
                plan[i] += 1
                ch = "plan_upgrade"
            if ch or rise:
                close_core(i, hitd, "changed")
                open_core(i, hitd, ch or "price_increase")
            if i in addons and E < -0.4 and r.random() < (0.35 if annual[i] else 0.05):
                a = addons.pop(i)
                a.update(ended=hitd, end_reason="removed")
                T["subs"].append(a)
            bill(i, hitd, w)
    for s in list(sub.values()) + list(addons.values()):
        T["subs"].append(s)
    acc = {
        "join": since,
        "signup": signup,
        "converted": converted,
        "churns": churns,
        "pilot": pilot,
        "seg": seg,
        "ind": ind,
        "geo": geo,
        "chan": chan,
        "annual": annual,
        "card": card,
        "size": seats,
        "end": end,
        "cause": cause,
        "onset": onset,
        "onset_why": onset_why,
        "fit": fit,
        "frail": frail,
        "price_sens": price_sens,
        "false_alarms": false_alarms,
        "nosdk": nosdk,
    }
    return T, acc, hist, shist


def account_ids(acc, r):
    """Every account's public id, and which accounts the exported window still knows."""
    n = len(acc["seg"])
    ids = np.array([f"SYN-{k:05d}" for k in r.permutation(np.arange(10001, 10001 + n))])
    return ids, acc["end"] >= WEEKS - SHOWN


def clean_tables(T, acc, ids, keep):
    """The seven tables as a company would export them: what may be served and learned from."""
    n = len(acc["seg"])
    cur = np.array([c for _, c in CUR])[acc["geo"]]

    def money(c):
        return [f"{int(x) // 100}.{int(x) % 100:02d}" for x in c]

    accounts = pd.DataFrame(
        {
            "i": np.arange(n),
            "account_id": ids,
            "account_name": [f"Synthetic Company {x[4:]}" for x in ids],
            "signup_at": acc["signup"],
            "customer_since": np.where(
                acc["converted"] & (acc["join"] <= AS_OF), acc["join"], np.datetime64("NaT", "D")
            ),
            "segment": np.array(SEG)[acc["seg"]],
            "industry": np.array(IND)[acc["ind"]],
            "country": np.array([c for c, _ in CUR])[acc["geo"]],
            "currency": cur,
            "acquisition_channel": np.array(["inbound", "outbound", "partner", "paid_ads"])[
                acc["chan"]
            ],
            "billing_interval": np.where(acc["annual"], "annual", "monthly"),
            "payment_method": np.where(acc["card"], "card", "bank_transfer"),
        }
    )[keep]
    s = pd.DataFrame(T["subs"])
    s = s[keep[s.account]]
    s["ended"] = pd.to_datetime(s.ended)
    s["started"] = pd.to_datetime(s.started)
    s = (
        s[s.ended.isna() | (s.ended >= pd.Timestamp(WIN0))]
        .sort_values(["account", "product", "started"])
        .reset_index(drop=True)
    )
    s = s[s.ended.isna() | (s.ended > s.started)].reset_index(drop=True)
    subs = pd.DataFrame(
        {
            "subscription_id": [f"SUB-{k:06d}" for k in range(1, len(s) + 1)],
            "account_id": ids[s.account],
            "product": s["product"],
            "plan": s.plan,
            "seats": s.seats.astype("Int64"),
            "mrr": money(s.cents),
            "currency": cur[s.account],
            "started_at": s.started,
            "ended_at": s.ended,
            "change_type": s.change,
            "end_reason": s.end_reason,
            "cancellation_reason": s.cancel,
        }
    )

    def tab(rows, cols):
        d = pd.DataFrame(rows, columns=["i", *cols])
        return d[keep[d.i]]

    w0, a1 = pd.Timestamp(WIN0), pd.Timestamp(AS_OF)
    inv = tab(T["inv"], ["issued_at", "due_at", "paid_at", "amount", "status", "payment_attempts"])
    for c in ("issued_at", "due_at", "paid_at"):
        inv[c] = pd.to_datetime(inv[c])
    inv = inv[inv.issued_at >= w0].sort_values(["issued_at", "i"]).reset_index(drop=True)
    late = inv.paid_at > a1
    inv.loc[late, "paid_at"] = pd.NaT
    inv.loc[late, "status"] = "open"  # not known yet on as_of
    recent = (inv.status == "failed") & (inv.issued_at > a1 - pd.Timedelta(days=28))
    inv.loc[recent, "status"] = "open"
    inv.insert(0, "invoice_id", [f"INV-{k:07d}" for k in range(1, len(inv) + 1)])
    inv.insert(1, "account_id", ids[inv.i])
    inv["amount"] = money(inv.amount)
    inv.insert(6, "currency", cur[inv.i])
    inv = inv.drop(columns="i")
    use = pd.concat(T["use"])
    use.insert(0, "account_id", ids[use.a])
    use = use.drop(columns="a").sort_values(["account_id", "week_start"]).reset_index(drop=True)
    t = tab(T["tic"], ["opened_at", "fr", "hrs", "category", "priority", "csat_score"])
    t["opened_at"] = pd.to_datetime(t.opened_at)
    t = t[t.opened_at >= w0].sort_values(["opened_at", "i"]).reset_index(drop=True)
    cutoff = a1 + pd.Timedelta(days=1)
    res = (t.opened_at + pd.to_timedelta(t.hrs, unit="h")).dt.floor("min")
    fr = (t.opened_at + pd.to_timedelta(t.fr, unit="h")).dt.floor("min")
    tic = pd.DataFrame(
        {
            "ticket_id": [f"TIC-{k:07d}" for k in range(1, len(t) + 1)],
            "account_id": ids[t.i],
            "opened_at": t.opened_at,
            "first_response_at": fr.where(fr < cutoff),
            "resolved_at": res.where(res < cutoff),
            "category": t.category,
            "priority": t.priority,
            "csat_score": t.csat_score.where(res < cutoff).astype("Int64"),
        }
    )
    q = tab(T["srv"], ["sent_at", "responded_at", "nps_score"])
    q["sent_at"] = pd.to_datetime(q.sent_at)
    q["responded_at"] = pd.to_datetime(q.responded_at)
    q = q[(q.sent_at >= w0)].sort_values(["sent_at", "i"]).reset_index(drop=True)
    fut = q.responded_at > a1
    q.loc[fut, ["responded_at", "nps_score"]] = [pd.NaT, np.nan]
    srv = pd.DataFrame(
        {
            "survey_id": [f"SRV-{k:06d}" for k in range(1, len(q) + 1)],
            "account_id": ids[q.i],
            "sent_at": q.sent_at,
            "responded_at": q.responded_at,
            "nps_score": q.nps_score.astype("Int64"),
        }
    )
    e = tab(T["ev"], ["event_date", "event_type"])
    e["event_date"] = pd.to_datetime(e.event_date)
    e = (
        e[(e.event_date >= w0) & (e.event_date <= a1)]
        .sort_values(["event_date", "i"])
        .reset_index(drop=True)
    )
    ev = pd.DataFrame(
        {
            "event_id": [f"EVT-{k:06d}" for k in range(1, len(e) + 1)],
            "account_id": ids[e.i],
            "event_date": e.event_date,
            "event_type": e.event_type,
        }
    )
    return {
        "accounts": accounts.drop(columns="i").sort_values("account_id").reset_index(drop=True),
        "subscriptions": subs,
        "invoices": inv,
        "usage_weekly": use,
        "support_tickets": tic,
        "nps_surveys": srv,
        "account_events": ev,
    }


def write_truth(acc, hist, shist, ids, keep, truth):
    """The hidden states and causes: for checking the generator, never an input of anything."""
    K = np.flatnonzero(keep)
    onset = acc["onset"]
    pd.DataFrame(
        {
            "account_id": ids[K],
            "decline_started": [str(D(o)) if o >= 0 else "" for o in onset[K]],
            "decline_trigger": acc["onset_why"][K],
            "hidden_fit": acc["fit"][K].round(4),
            "hidden_unmeasured": acc["frail"][K].round(4),
            "recovered_dips": acc["false_alarms"][K],
            "price_sensitivity": acc["price_sens"][K].round(4),
            "tracking_never_installed": acc["nosdk"][K],
        }
    ).to_csv(truth / "accounts_truth.csv", index=False)
    pd.DataFrame(
        [(ids[i], d, c) for i, d, c in acc["churns"] if keep[i] and d >= WIN0],
        columns=["account_id", "churned_at", "true_cause"],
    ).to_csv(truth / "churn_truth.csv", index=False)
    rows = []
    for w in range(WEEKS - SHOWN, WEEKS, 4):
        m = K[(acc["end"][K] > w) & (acc["join"][K] <= D(w))]
        rows.append(
            pd.DataFrame(
                {
                    "account_id": ids[m],
                    "week_start": D(w),
                    "engagement": hist[m, w].round(4),
                    "satisfaction": shist[m, w].round(4),
                }
            )
        )
    pd.concat(rows).to_csv(truth / "hidden_states.csv", index=False)


def write_raw(tables, r, raw, truth):
    """The clean tables with logged defects put in; returns the rows of each and the defects."""
    log, R = [], {k: d.copy().astype(object).where(d.notna(), None) for k, d in tables.items()}
    for k, d in tables.items():
        for c in d.columns:
            if str(d[c].dtype).startswith("datetime"):
                R[k][c] = (
                    d[c]
                    .dt.strftime("%Y-%m-%d %H:%M" if k == "support_tickets" else "%Y-%m-%d")
                    .astype(object)
                    .where(d[c].notna(), None)
                )
    pk = {
        "accounts": "account_id",
        "subscriptions": "subscription_id",
        "invoices": "invoice_id",
        "support_tickets": "ticket_id",
        "nps_surveys": "survey_id",
        "account_events": "event_id",
    }

    def key(k, j):
        return (
            f"{R[k].at[j, 'account_id']}|{R[k].at[j, 'week_start']}"
            if k == "usage_weekly"
            else R[k].at[j, pk[k]]
        )

    used = {k: set() for k in R}

    def pick(k, cnt, mask=None):
        pool = np.flatnonzero(mask if mask is not None else np.ones(len(R[k]), bool))
        pool = np.array([p for p in pool if p not in used[k]])
        g = r.choice(pool, min(cnt, len(pool)), replace=False)
        used[k].update(g.tolist())
        return g

    def hurt(k, code, cnt, col, f, mask=None):
        for j in pick(k, cnt, mask):
            old = R[k].at[j, col]
            ident = key(k, j)
            R[k].at[j, col] = f(old, j)
            log.append((k, ident, code, col, old, R[k].at[j, col]))

    L = {k: len(d) for k, d in R.items()}
    hurt(
        "support_tickets",
        "orphan_account",
        int(L["support_tickets"] * 0.008),
        "account_id",
        lambda _o, _j: f"SYN-9{int(r.integers(1000, 9999))}",
    )
    hurt(
        "invoices",
        "orphan_account",
        int(L["invoices"] * 0.004),
        "account_id",
        lambda _o, _j: f"SYN-9{int(r.integers(1000, 9999))}",
    )
    hurt(
        "support_tickets",
        "resolved_before_opened",
        int(L["support_tickets"] * 0.005),
        "resolved_at",
        lambda _o, j: (
            pd.Timestamp(R["support_tickets"].at[j, "opened_at"])
            - pd.Timedelta(hours=int(r.integers(2, 90)))
        ).strftime("%Y-%m-%d %H:%M"),
        tables["support_tickets"].resolved_at.notna().to_numpy(),
    )
    hurt(
        "invoices",
        "currency_mismatch",
        int(L["invoices"] * 0.003),
        "currency",
        lambda o, _j: "EUR" if o != "EUR" else "USD",
    )
    hurt("invoices", "negative_amount", 40, "amount", lambda o, _j: "-" + o)
    hurt("usage_weekly", "impossible_value", 300, "active_users", lambda o, _j: int(o) * 100 + 9999)
    hurt("usage_weekly", "negative_count", 120, "sessions", lambda o, _j: -int(o) - 1)
    hurt(
        "accounts",
        "country_spelling",
        180,
        "country",
        lambda o, _j: {
            "US": "United States",
            "GB": "UK",
            "DE": "Germany",
            "FR": "france",
            "NL": "Holland",
            "CA": "canada",
        }[o],
    )
    hurt("accounts", "missing_segment", 90, "segment", lambda _o, _j: None)
    hurt(
        "subscriptions",
        "date_format",
        int(L["subscriptions"] * 0.02),
        "started_at",
        lambda o, _j: pd.Timestamp(o).strftime("%d/%m/%Y"),
    )
    hurt(
        "subscriptions",
        "ended_before_started",
        35,
        "ended_at",
        lambda _o, j: (
            pd.Timestamp(tables["subscriptions"].at[j, "started_at"])
            - pd.Timedelta(days=int(r.integers(3, 60)))
        ).strftime("%Y-%m-%d"),
        tables["subscriptions"].ended_at.notna().to_numpy(),
    )
    hurt(
        "nps_surveys",
        "score_out_of_range",
        45,
        "nps_score",
        lambda _o, _j: int(r.choice([11, 20, 100])),
        tables["nps_surveys"].nps_score.notna().to_numpy(),
    )
    for k, f in (("usage_weekly", 0.006), ("invoices", 0.005), ("support_tickets", 0.004)):
        g = pick(k, int(L[k] * f))
        log.extend((k, key(k, j), "duplicate_row", "", "", "") for j in g)
        R[k] = pd.concat([R[k], R[k].loc[g]]).sample(frac=1, random_state=int(r.integers(1 << 31)))
    for k, d in R.items():
        d.to_csv(raw / f"{k}.csv", index=False)
    pd.DataFrame(
        log, columns=["table", "row_key", "defect", "column", "original", "written"]
    ).to_csv(truth / "raw_defects.csv", index=False)
    return {k: len(d) for k, d in R.items()}, len(log)


def generate(seed, scale=1, memory=True):
    """The clean tables alone, in memory: the hidden truth is never written down."""
    T, acc, _, _ = simulate(seed, memory, scale)
    return clean_tables(T, acc, *account_ids(acc, np.random.default_rng([seed, 7])))


def export(T, acc, hist, shist, out, seed):
    """All three layers under ``out``: ``clean/``, ``truth/`` and ``raw/``, with a manifest."""
    r = np.random.default_rng([seed, 7])
    clean, truth, raw = out / "clean", out / "truth", out / "raw"
    for p in (clean, truth, raw):
        p.mkdir(parents=True, exist_ok=True)
    ids, keep = account_ids(acc, r)
    tables = clean_tables(T, acc, ids, keep)
    for k, d in tables.items():
        d.to_csv(clean / f"{k}.csv", index=False)
    write_truth(acc, hist, shist, ids, keep, truth)
    raw_rows, defects = write_raw(tables, r, raw, truth)
    (out / "manifest.json").write_text(
        json.dumps(
            {
                "version": VERSION,
                "seed": seed,
                "synthetic": True,
                "window_start": str(WIN0),
                "as_of": str(AS_OF),
                "rows": {k: len(d) for k, d in tables.items()},
                "raw_rows": raw_rows,
                "raw_defects": defects,
            },
            indent=1,
        )
    )


def main(argv=None):
    a = argparse.ArgumentParser(description="Write the synthetic SaaS history to a folder.")
    a.add_argument("out", type=Path)
    a.add_argument("--seed", type=int, default=20261222)
    a.add_argument(
        "--no-memory", action="store_true", help="control: churn depends on the present level only"
    )
    a.add_argument(
        "--scale",
        type=int,
        default=1,
        choices=range(1, 13),
        help="1 = about 4,000 accounts, 4 = about 16,000",
    )
    x = a.parse_args(argv)
    export(*simulate(x.seed, not x.no_memory, x.scale), x.out, x.seed)


if __name__ == "__main__":
    main()
