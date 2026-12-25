import marimo

__generated_with = "0.25.2"
app = marimo.App(width="full", app_title="Buff Card")


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    # Buff Card Analyzer
    """)
    return


@app.cell(hide_code=True)
def imports():
    import marimo as mo
    from collections import defaultdict
    import re
    import polars as pl
    import altair as alt

    return alt, defaultdict, mo, pl, re


@app.cell(hide_code=True)
def upload_ical(mo):
    ical_upload = mo.ui.file(filetypes=[".ics"], kind="area")
    return (ical_upload,)


@app.cell(hide_code=True)
def _(ical_upload, mo):
    mo.md(rf"""
    ## Upload Buff Card Calendar

    {ical_upload}
    """)
    return


@app.cell(hide_code=True)
def helpers1():
    def parse_dt(dt_str):
        """Parse iCalendar date-time string to date object."""
        if not dt_str:
            return None
        formats = [
            "%Y%m%dT%H%M%SZ",
            "%Y%m%dT%H%M%S",
            "%Y%m%d",
        ]
        from datetime import datetime
        for fmt in formats:
            try:
                dt = datetime.strptime(dt_str, fmt)
                return dt.date()  # Convert to date object
            except ValueError:
                continue
        return None

    def weekday_abbr(dt):
        if dt is None:
            return ""
        return dt.strftime('%a')

    # Simple iCalendar parser
    def parse_ics(text):
        events = []
        current = {}
        in_event = False
        for raw_line in text.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            if line == 'BEGIN:VEVENT':
                in_event = True
                current = {}
                continue
            if line == 'END:VEVENT':
                in_event = False
                events.append(current)
                continue
            if in_event and ':' in line:
                key, val = line.split(':', 1)
                key = key.split(';')[0].upper()
                if key in current:
                    current[key] = current[key] + '\n' + val
                else:
                    current[key] = val
        return events

    return parse_dt, parse_ics


@app.cell(hide_code=True)
def helpers2(re):
    def clean_and_parse_summary(summary: str) -> tuple[str, int, str]:
        """
        Clean and parse the event summary string.

        Args:
            summary: Raw summary string from iCalendar (e.g., "1-25 CMDT")

        Returns:
            tuple of (day_type, meeting_num, cleaned_summary)
            - day_type: "1" or "2" from prefix
            - meeting_num: integer from the prefix
            - cleaned_summary: summary text without the day_type and meeting_num prefix
        """
        if not summary or not summary.strip():
            return (None, None, "")

        # Replace escaped semicolons with em dash
        _cleaned = summary.replace("\\;", " - ")

        # Extract day_type and meeting_num from prefix
        if "-" in _cleaned:
            _prefix_part = _cleaned.split("-")[0].strip()
            if _prefix_part in ["1", "2"]:
                _day_type = int(_prefix_part)
                # Get the rest after prefix
                _rest = _cleaned[len(_prefix_part) :].lstrip("-").strip()
                # Extract meeting number (first number found)
                _match = re.search(r"^(\d+)", _rest)
                if _match:
                    _meeting_num = int(_match.group(1))
                    # Remove the meeting number from the summary
                    _summary_text = _rest[len(_match.group(1)) :].strip()
                    return (_day_type, _meeting_num, _summary_text)

        return (None, None, _cleaned)

    def weekday_name(dt) -> str:
        """Convert date to weekday name (e.g., 'Monday')."""
        if dt is None:
            return ""
        return dt.strftime('%A')

    return clean_and_parse_summary, weekday_name


@app.cell(hide_code=True)
def parse_ical(ical_upload, mo, parse_dt, parse_ics):
    mo.stop(not ical_upload.value, mo.md("### Upload the buff card file to continue."))

    file_contents = ical_upload.value[0].contents
    filename = ical_upload.value[0].name
    text = file_contents.decode('utf-8', errors='ignore')

    events = parse_ics(text)

    # Filter and collect raw date objects
    day1 = []
    day2 = []

    for ev in events:
        _summary = ev.get('SUMMARY', '').strip()
        if not _summary:
            continue
        dt_obj = parse_dt(ev.get('DTSTART', ''))
        if dt_obj is None:
            continue
        if _summary.startswith('1-'):
            day1.append((dt_obj, _summary))
        elif _summary.startswith('2-'):
            day2.append((dt_obj, _summary))

    # Sort by date to ensure sequential order
    day1.sort(key=lambda x: x[0])
    day2.sort(key=lambda x: x[0])
    return (events,)


@app.cell(hide_code=True)
def _(mo):
    mo.md("""
    ## Data Ingestion
    """)
    return


@app.cell(hide_code=True)
def df(clean_and_parse_summary, events, mo, parse_dt, pl, weekday_name):
    # Convert events to polars DataFrame
    # Process all events from the parsed iCalendar data
    df_events_data = []

    for _event in events:
        _raw_summary = _event.get('SUMMARY', '').strip()
        if not _raw_summary:
            continue

        _start_dt = parse_dt(_event.get('DTSTART', ''))
        if _start_dt is None:
            continue

        _day_type, _meeting_num, _cleaned_summary = clean_and_parse_summary(_raw_summary)

        if _day_type is None:
            continue

        df_events_data.append({
            'date': _start_dt,
            'week_num': _start_dt.isocalendar()[1],  # ISO week number
            'day': weekday_name(_start_dt),
            'day_type': _day_type,
            'meeting_num': _meeting_num,
            'summary': _cleaned_summary,
        })

    # Create polars DataFrame
    events_df = pl.DataFrame(df_events_data)

    # Validate we have exactly 40 events for each day type
    day_type_counts = events_df["day_type"].value_counts()

    has_40_day1 = day_type_counts.filter(pl.col("day_type") == 1)["count"].item() == 40
    has_40_day2 = day_type_counts.filter(pl.col("day_type") == 2)["count"].item() == 40

    mo.stop(
        not (has_40_day1 and has_40_day2),
        mo.md("#### Invalid Buff Card. There should be exactly 40x day 1 and 40x day 2 instances."),
    )


    # Sort by date and then by day_type and meeting_num for consistent ordering
    events_df = events_df.sort(['date', 'day_type', 'meeting_num'])

    events_df
    return (events_df,)


@app.cell(hide_code=True)
def _(mo):
    mo.md("""
    ## Data Filtering

    - Remove DEAN Prime days
    - Remove Fridays from 5-day weeks
    - Remove last day of classes
    """)
    return


@app.cell(hide_code=True)
def df_filtered(defaultdict, events_df, pl):
    # Apply filtering using polars operations
    # Remove DEAN Prime events
    filtered_df = events_df.filter(~pl.col('summary').str.contains('DEAN Prime'))

    # Group by ISO week and apply Friday-drop rule for weeks with >4 classes
    # This is more complex and requires a custom approach

    # Group by ISO week
    _week_groups = defaultdict(list)
    for _row in filtered_df.iter_rows(named=True):
        _week_key = _row['week_num']
        _week_groups[_week_key].append(_row)

    # Apply Friday-drop rule
    _final_rows = []
    _friday_drops_count = 0
    for _week_key, _week_rows in _week_groups.items():
        _week_df = pl.DataFrame(_week_rows)

        # If more than 4 classes, drop Friday classes
        if len(_week_rows) > 4:
            _friday_classes = _week_df.filter(pl.col('day') == 'Friday')
            _friday_drops_count += len(_friday_classes)
            _week_df = _week_df.filter(pl.col('day') != 'Friday')

        _final_rows.extend(_week_df.iter_rows(named=True))

    # Create final DataFrame
    final_df = pl.DataFrame(_final_rows)

    # Sort by date
    final_df = final_df.sort(['date', 'day_type', 'meeting_num'])

    # Remove the very last day of classes
    _last_day_removal_count = 0
    if len(final_df) > 0:
        last_date = final_df['date'].max()
        _last_day_removal_count = len(final_df.filter(pl.col('date') == last_date))
        final_df = final_df.filter(pl.col('date') != last_date)

    # Display with summary
    print(f"Original meetings: {len(events_df)}")
    print(f"DEAN Prime events removed: {len(events_df) - len(filtered_df)}")
    print(f"Friday classes removed: {_friday_drops_count}")
    print(f"Last day of classes removed: {_last_day_removal_count}")

    # Count day_type 1 vs 2 in final_df
    _final_day_type_counts = final_df['day_type'].value_counts()
    for row in _final_day_type_counts.iter_rows(named=True):
        print(f"Day type {row['day_type']}: {row['count']} events")

    final_df
    return (final_df,)


@app.cell(hide_code=True)
def _(final_df, mo):
    table = mo.ui.table(data=final_df, pagination=False, initial_selection=range(0,len(final_df)))

    table
    return (table,)


@app.cell(hide_code=True)
def _(alt, table):
    # Create a calendar view with meetings marked
    calendar_by_week = alt.Chart(table.value).mark_point(
        size=100,
        filled=True,
        opacity=0.8
    ).encode(
        x=alt.X('week_num:O', title='Week Number'),
        y=alt.Y('day:O', title='Day of Week', sort=['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
        color=alt.Color('day_type:N', title='Day Type', scale=alt.Scale(range=['#1f77b4', '#ff7f0e'])),
        tooltip=[
            alt.Tooltip('week_num:O', title='Week'),
            alt.Tooltip('date:T', title='Date', format='%a, %b %d'),
            alt.Tooltip('day_type:O', title='Day Type'),
            alt.Tooltip('meeting_num:O', title='Meeting #'),
            alt.Tooltip('summary:N', title='Summary')
        ]
    ).properties(
        title='Weekly Calendar View of Class Meetings',
        width="container",
        height=200
    ).interactive()

    # Add selection capability for deletion decisions
    selection = alt.selection_point(fields=['week_num', 'day', 'day_type', 'meeting_num'])
    interactive_calendar = calendar_by_week.add_params(selection).encode(
        opacity=alt.condition(selection, alt.value(1), alt.value(0.3))
    )

    interactive_calendar
    return


@app.cell(hide_code=True)
def _(mo, table):
    # Count day_type 1 vs 2 in final_df
    _final_day_type_counts = table.value.sort('day_type')['day_type'].value_counts()

    _out = ""
    for _row in _final_day_type_counts.iter_rows(named=True):
        _out += f"#### Day {_row['day_type']}: {_row['count']} meetings\n"

    mo.md(_out)
    return


@app.cell(hide_code=True)
def _(mo, pl, table):
    # Pair Day 1 and Day 2 meetings in date order for the first 30 meetings
    _selected_meetings = table.value.sort(['date', 'day_type'])


    def _as_date_str(d) -> str:
        return str(d)[:10]


    _day1_dates = [
        _as_date_str(d)
        for d in _selected_meetings.filter(pl.col('day_type') == 1)['date'].to_list()
    ]
    _day2_dates = [
        _as_date_str(d)
        for d in _selected_meetings.filter(pl.col('day_type') == 2)['date'].to_list()
    ]

    # Always render 30 rows: trim when there are more than 30 meetings, blank-pad when fewer
    _day1_dates = (_day1_dates + [''] * 30)[:30]
    _day2_dates = (_day2_dates + [''] * 30)[:30]

    _schedule_md = ['| Meeting | Day 1 | Day 2 |', '| --- | --- | --- |']
    for _i in range(30):
        _schedule_md.append(
            f'| {_i + 1} | {_day1_dates[_i]} | {_day2_dates[_i]} |'
        )

    mo.md('\n'.join(_schedule_md))
    return


@app.cell(hide_code=True)
def _(mo, table):
    mo.vstack([
    mo.md("## Final Selection"),
        table.value

    ])
    return


if __name__ == "__main__":
    app.run()
