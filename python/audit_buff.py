#!/usr/bin/env python3
"""Standalone re-implementation of buff.py notebook logic, exactly as written."""

import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path

FIXTURE = Path(__file__).resolve().parent.parent / "fixtures" / "example-buff-card.ics"


def parse_dt(dt_str):
    if not dt_str:
        return None
    formats = ["%Y%m%dT%H%M%SZ", "%Y%m%dT%H%M%S", "%Y%m%d"]
    for fmt in formats:
        try:
            return datetime.strptime(dt_str, fmt).date()
        except ValueError:
            continue
    return None


def parse_ics(text):
    events = []
    current = {}
    in_event = False
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line == "BEGIN:VEVENT":
            in_event = True
            current = {}
            continue
        if line == "END:VEVENT":
            in_event = False
            events.append(current)
            continue
        if in_event and ":" in line:
            key, val = line.split(":", 1)
            key = key.split(";")[0].upper()
            if key in current:
                current[key] = current[key] + "\n" + val
            else:
                current[key] = val
    return events


def clean_and_parse_summary(summary):
    if not summary or not summary.strip():
        return (None, None, "")
    _cleaned = summary.replace("\\;", " - ")
    if "-" in _cleaned:
        _prefix_part = _cleaned.split("-")[0].strip()
        if _prefix_part in ["1", "2"]:
            _day_type = int(_prefix_part)
            _rest = _cleaned[len(_prefix_part) :].lstrip("-").strip()
            _match = re.search(r"^(\d+)", _rest)
            if _match:
                _meeting_num = int(_match.group(1))
                _summary_text = _rest[len(_match.group(1)) :].strip()
                return (_day_type, _meeting_num, _summary_text)
    return (None, None, _cleaned)


def main():
    with FIXTURE.open("r", encoding="utf-8", errors="ignore") as f:
        text = f.read()

    events = parse_ics(text)

    rows = []
    nonclass = []
    for ev in events:
        s = ev.get("SUMMARY", "").strip()
        if not s:
            continue
        d = parse_dt(ev.get("DTSTART", ""))
        if d is None:
            continue
        dt, mn, cs = clean_and_parse_summary(s)
        if dt is None:
            nonclass.append((d, s))
            continue
        rows.append(
            {
                "date": d,
                "iso_year": d.isocalendar()[0],
                "week_num": d.isocalendar()[1],
                "day": d.strftime("%A"),
                "day_type": dt,
                "meeting_num": mn,
                "summary": cs,
                "raw": s,
            }
        )
    rows.sort(key=lambda r: (r["date"], r["day_type"], r["meeting_num"]))

    print("=" * 78)
    print("1. TOTALS")
    print("=" * 78)
    print(f"Total VEVENTs parsed: {len(events)}")
    d1 = [r for r in rows if r["day_type"] == 1]
    d2 = [r for r in rows if r["day_type"] == 2]
    print(
        f"day-1 meetings: {len(d1)}  nums {min(r['meeting_num'] for r in d1)}..{max(r['meeting_num'] for r in d1)}"
    )
    print(
        f"day-2 meetings: {len(d2)}  nums {min(r['meeting_num'] for r in d2)}..{max(r['meeting_num'] for r in d2)}"
    )
    print(f"class total: {len(rows)}")
    print(f"non-class events with summary+date: {len(nonclass)}")
    print(
        f"empty-summary events: {sum(1 for ev in events if not ev.get('SUMMARY', '').strip())}"
    )
    print(
        f"events with unparseable/missing DTSTART: {sum(1 for ev in events if parse_dt(ev.get('DTSTART', '')) is None)}"
    )
    miss1 = sorted(set(range(1, 41)) - {r["meeting_num"] for r in d1})
    miss2 = sorted(set(range(1, 41)) - {r["meeting_num"] for r in d2})
    print(f"missing type1 nums: {miss1}")
    print(f"missing type2 nums: {miss2}")
    print()

    print("=" * 78)
    print("2. DEAN Prime REMOVALS")
    print("=" * 78)
    for r in rows:
        if "DEAN Prime" in r["summary"]:
            print(
                f"  {r['date'].isoformat()} {r['day']} t{r['day_type']} m{r['meeting_num']}: raw={r['raw']!r} cleaned={r['summary']!r}"
            )

    filtered = [r for r in rows if "DEAN Prime" not in r["summary"]]
    weeks = defaultdict(list)
    for r in filtered:
        weeks[r["week_num"]].append(r)

    print()
    print("=" * 78)
    print("3. FRIDAY DROP (filtered set, grouped by week_num)")
    print("=" * 78)
    friday_drops = []
    for wk in sorted(weeks):
        wr = weeks[wk]
        if len(wr) > 4:
            fr = [r for r in wr if r["day"] == "Friday"]
            friday_drops.extend(fr)
            print(f"  week {wk}: {len(wr)} classes -> drop {len(fr)} Friday(s)")
            for r in fr:
                print(
                    f"      {r['date'].isoformat()} {r['day']} t{r['day_type']} m{r['meeting_num']}: {r['raw']!r}"
                )
        else:
            print(f"  week {wk}: {len(wr)} classes -> no drop")
    print(f"Total Friday drops: {len(friday_drops)}")
    oweeks = defaultdict(list)
    for r in rows:
        oweeks[r["week_num"]].append(r)
    o_drops = sum(
        len([r for r in wr if r["day"] == "Friday"])
        for wr in oweeks.values()
        if len(wr) > 4
    )
    print(
        f"[comparison] If Friday drop used ORIGINAL set: total drops {o_drops}; big weeks {[(w, len(wr)) for w, wr in sorted(oweeks.items()) if len(wr) > 4]}"
    )
    print(
        f"  notebook big weeks: {[(w, len(wr)) for w, wr in sorted(weeks.items()) if len(wr) > 4]}"
    )

    final = []
    for wk, wr in weeks.items():
        if len(wr) > 4:
            wr = [r for r in wr if r["day"] != "Friday"]
        final.extend(wr)
    final.sort(key=lambda r: (r["date"], r["day_type"], r["meeting_num"]))

    last_date = max(r["date"] for r in final)
    last_rem = [r for r in final if r["date"] == last_date]
    final = [r for r in final if r["date"] != last_date]

    print()
    print("=" * 78)
    print("4. FINAL-MEETING REMOVAL")
    print("=" * 78)
    print(f"last remaining date: {last_date.isoformat()} ({last_date.strftime('%A')})")
    print(f"rows notebook removes: {len(last_rem)}")
    for r in last_rem:
        print(
            f"  {r['date'].isoformat()} {r['day']} t{r['day_type']} m{r['meeting_num']}: {r['raw']!r}"
        )

    by_date = defaultdict(list)
    for r in rows:
        by_date[r["date"]].append(r)
    twos = {d: rs for d, rs in by_date.items() if len(rs) > 1}
    print(f"dates with >1 class meeting (original set): {len(twos)}")
    for d, rs in sorted(twos.items()):
        print(f"  {d}: {[(r['day_type'], r['meeting_num']) for r in rs]}")

    print()
    print("=" * 78)
    print("5. FINAL COUNTS + 30-ROW TABLE")
    print("=" * 78)
    fc1 = [r for r in final if r["day_type"] == 1]
    fc2 = [r for r in final if r["day_type"] == 2]
    print(f"final day-1: {len(fc1)}  day-2: {len(fc2)}  total: {len(final)}")
    print("[notebook stdout]")
    print(f"Original meetings: {len(rows)}")
    print(f"DEAN Prime events removed: {len(rows) - len(filtered)}")
    print(f"Friday classes removed: {len(friday_drops)}")
    print(f"Last day of classes removed: {len(last_rem)}")
    d1_dates = [r["date"].isoformat() for r in final if r["day_type"] == 1]
    d2_dates = [r["date"].isoformat() for r in final if r["day_type"] == 2]
    d1_dates = (d1_dates + [""] * 30)[:30]
    d2_dates = (d2_dates + [""] * 30)[:30]
    print("table:")
    for i in range(30):
        print(f"| {i + 1} | {d1_dates[i]} | {d2_dates[i]} |")
    print(
        f"rows rendered: 30 (day1 filled {sum(1 for d in d1_dates if d)}, day2 filled {sum(1 for d in d2_dates if d)})"
    )

    print()
    print("=" * 78)
    print("6. EDGE CASES")
    print("=" * 78)
    esc = [r for r in rows if "\\;" in r["raw"]]
    print(f"escaped ';' in class summaries: {len(esc)}")
    for r in esc:
        print(f"  raw={r['raw']!r} -> cleaned={r['summary']!r}")
    print("FR-4 examples:")
    for r in rows:
        if r["meeting_num"] == 25 and r["day_type"] == 1:
            print(
                f"  1-25: day_type={r['day_type']} meeting_num={r['meeting_num']} summary={r['summary']!r}"
            )
        if r["meeting_num"] == 1 and r["day_type"] == 2:
            print(
                f"  2-1: day_type={r['day_type']} meeting_num={r['meeting_num']} summary={r['summary']!r}"
            )
    nonum = []
    for ev in events:
        s = ev.get("SUMMARY", "").strip()
        if not s or parse_dt(ev.get("DTSTART", "")) is None:
            continue
        dt, mn, cs = clean_and_parse_summary(s)
        if dt is not None and mn is None:
            nonum.append((parse_dt(ev.get("DTSTART", "")), s))
    print(f"class-prefixed with no number: {len(nonum)} {nonum}")
    empt = [r for r in rows if r["summary"] == ""]
    print(f"class meetings with empty cleaned summary: {len(empt)}")
    for r in empt:
        print(
            f"  {r['date'].isoformat()} t{r['day_type']} m{r['meeting_num']}: {r['raw']!r}"
        )
    variant = {}
    for ev in events:
        v = ev.get("DTSTART", "")
        if re.fullmatch(r"\d{8}T\d{6}Z", v):
            k = "YYYYMMDDTHHMMSSZ"
        elif re.fullmatch(r"\d{8}T\d{6}", v):
            k = "YYYYMMDDTHHMMSS"
        elif re.fullmatch(r"\d{8}", v):
            k = "YYYYMMDD"
        else:
            k = "OTHER:" + v
        variant[k] = variant.get(k, 0) + 1
    print(f"DTSTART variants: {variant}")
    multi = [
        ev
        for ev in events
        if "\n" in ev.get("SUMMARY", "") or "\n" in ev.get("DTSTART", "")
    ]
    print(f"events with repeated SUMMARY/DTSTART keys: {len(multi)}")
    years = sorted({r["date"].year for r in rows})
    iy = sorted({r["iso_year"] for r in rows})
    print(f"calendar years: {years}; ISO years: {iy}")
    wk_years = defaultdict(set)
    for r in rows:
        wk_years[r["week_num"]].add(r["iso_year"])
    print(
        f"week_nums colliding across ISO years: {{w:ys for w,ys in wk_years.items() if len(ys)>1}}"
    )
    print(
        f"ISO week range: {min(r['week_num'] for r in rows)}..{max(r['week_num'] for r in rows)}"
    )
    print(
        f"first class date: {min(r['date'] for r in rows)}; last class date: {max(r['date'] for r in rows)}"
    )


if __name__ == "__main__":
    main()
