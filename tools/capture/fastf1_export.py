#!/usr/bin/env python3
"""Export a FastF1 session into the same raw cache layout as OpenF1 capture.

FastF1 is an optional Python fallback for the build-time capture step. It is
never used by the runtime, the ingester tests, or CI. Install it in a local
environment (``pip install fastf1``) and run:

    python tools/capture/fastf1_export.py --year 2024 --round 1 --out tools/capture/.cache/fastf1/2024_1

Then build a pack from the exported directory without touching OpenF1:

    npm run packs:build -- --session 2024001 --race 2024_bahrain_fastf1 --raw-dir tools/capture/.cache/fastf1/2024_1

The exporter writes OpenF1-shaped JSON arrays for the endpoints the pack
builder reads. Intervals are intentionally left empty; the ingester derives
gaps from laps when a pack has no interval samples.
"""

from __future__ import annotations

import argparse
import json
import math
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

try:
    import fastf1
    import pandas as pd
except ImportError as exc:  # pragma: no cover - only hit without FastF1
    raise SystemExit(
        "FastF1 fallback requires the optional fastf1 package "
        "(pip install fastf1)."
    ) from exc


def main() -> None:
    args = parse_args()
    if args.fastf1_cache:
        fastf1.Cache.enable_cache(args.fastf1_cache)

    session = fastf1.get_session(args.year, args.round, "R")
    session.load(laps=True, telemetry=True, weather=True, messages=True)

    event = session.event
    round_number = to_int(value_of(event, "RoundNumber")) or args.round
    session_key = args.session_key or args.year * 1000 + round_number
    out_dir = Path(args.out or f"tools/capture/.cache/{session_key}")
    out_dir.mkdir(parents=True, exist_ok=True)

    session_start = to_timestamp(
        value_of(session.session_info, "StartDate")
        or value_of(event, "Session5Date")
        or value_of(event, "EventDate")
    )
    if session_start is None:
        raise SystemExit("FastF1 session has no usable start timestamp")
    session_end = to_timestamp(value_of(session.session_info, "EndDate"))

    event_name = (
        to_text(value_of(event, "OfficialEventName"))
        or to_text(value_of(event, "EventName"))
        or "Race"
    )
    country = to_text(value_of(event, "Country"))
    location = to_text(value_of(event, "Location")) or to_text(
        getattr(session.circuit, "name", None)
    )

    files: dict[str, Any] = {}
    files["session.json"] = [
        {
            "session_key": session_key,
            "meeting_key": session_key,
            "year": args.year,
            "round": round_number,
            "session_name": event_name,
            "session_type": "Race",
            "country_name": country,
            "location": location,
            "circuit_short_name": location or event_name,
            "date_start": to_iso(session_start),
            "date_end": to_iso(session_end) if session_end else None,
            "is_cancelled": False,
        }
    ]
    files["calendar.json"] = export_calendar(args.year, round_number, session_key)
    files["drivers.json"] = export_drivers(session)
    files["laps.json"] = export_laps(session)
    files["position.json"] = export_positions(session)
    files["intervals.json"] = []
    files["race_control.json"] = export_race_control(session, session_start)
    files["weather.json"] = export_weather(session, session_start)
    files["pit.json"] = export_pit(session, session_start)
    files["stints.json"] = export_stints(session)
    files["overtakes.json"] = []

    location_files = export_locations(session)
    files.update(location_files)

    endpoints = {
        name.removesuffix(".json"): len(payload)
        for name, payload in files.items()
        if isinstance(payload, list)
    }
    meta = {
        "sessionKey": session_key,
        "source": "fastf1",
        "baseUrl": "https://github.com/theOehrly/Fast-F1",
        "capturedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "endpoints": endpoints,
    }

    for name, payload in files.items():
        write_json(out_dir / name, payload)
    write_json(out_dir / "meta.json", meta)

    print(
        f"exported FastF1 session {args.year} round {round_number} "
        f"to {out_dir} ({len(files)} files)"
    )
    print(f"build with: npm run packs:build -- --session {session_key} "
          f"--race <name> --raw-dir {out_dir}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--round", type=int, required=True)
    parser.add_argument("--out", help="output raw directory")
    parser.add_argument(
        "--session-key",
        type=int,
        help="pack session key (default: year * 1000 + round)",
    )
    parser.add_argument(
        "--fastf1-cache",
        help="optional FastF1 cache directory",
    )
    return parser.parse_args()


def export_calendar(year: int, target_round: int, session_key: int) -> list[dict[str, Any]]:
    schedule = fastf1.get_event_schedule(year, include_testing=False)
    rows: list[dict[str, Any]] = []
    for _, event in schedule.iterrows():
        round_number = to_int(value_of(event, "RoundNumber"))
        if round_number is None or round_number < 1:
            continue
        if round_number == target_round:
            key = session_key
        else:
            key = year * 1000 + round_number
        race_date = (
            value_of(event, "Session5Date")
            or value_of(event, "EventDate")
        )
        cancelled = value_of(event, "Cancelled")
        rows.append(
            {
                "session_key": key,
                "year": year,
                "round_number": round_number,
                "session_type": "Race",
                "session_name": "Race",
                "date_start": to_iso(race_date),
                "is_cancelled": bool(cancelled) if cancelled is not None else False,
            }
        )
    return rows


def export_drivers(session: Any) -> list[dict[str, Any]]:
    drivers: list[dict[str, Any]] = []
    seen: set[int] = set()
    results = getattr(session, "results", None)
    if results is not None and not results.empty:
        for _, row in results.iterrows():
            number = to_int(value_of(row, "DriverNumber"))
            if number is None or number <= 0 or number in seen:
                continue
            seen.add(number)
            first_name = to_text(value_of(row, "FirstName"))
            last_name = to_text(value_of(row, "LastName"))
            full_name = (
                to_text(value_of(row, "FullName"))
                or (
                    f"{first_name} {last_name}"
                    if first_name and last_name
                    else None
                )
            )
            drivers.append(
                {
                    "driver_number": number,
                    "broadcast_name": (
                        to_text(value_of(row, "BroadcastName")) or full_name
                    ),
                    "full_name": full_name,
                    "name_acronym": to_text(value_of(row, "Abbreviation")),
                    "team_name": to_text(value_of(row, "TeamName")),
                    "team_colour": colour_or_none(value_of(row, "TeamColor")),
                    "first_name": first_name,
                    "last_name": last_name,
                    "headshot_url": to_text(value_of(row, "HeadshotUrl")),
                    "country_code": to_text(value_of(row, "CountryCode")),
                }
            )
    if not drivers:
        for driver in getattr(session, "drivers", []) or []:
            number = to_int(driver)
            if number is None or number <= 0 or number in seen:
                continue
            seen.add(number)
            drivers.append(
                {
                    "driver_number": number,
                    "broadcast_name": None,
                    "full_name": None,
                    "name_acronym": None,
                    "team_name": None,
                    "team_colour": None,
                    "first_name": None,
                    "last_name": None,
                    "headshot_url": None,
                    "country_code": None,
                }
            )
    drivers.sort(key=lambda row: row["driver_number"])
    return drivers


def export_laps(session: Any) -> list[dict[str, Any]]:
    laps = session.laps
    rows: list[dict[str, Any]] = []
    if laps is None or laps.empty:
        return rows

    grouped: dict[int, list[Any]] = {}
    for _, row in laps.iterrows():
        number = to_int(value_of(row, "DriverNumber"))
        lap_number = to_int(value_of(row, "LapNumber"))
        if number is None or lap_number is None or number <= 0 or lap_number <= 0:
            continue
        grouped.setdefault(number, []).append(row)

    for number in sorted(grouped):
        driver_rows = sorted(
            grouped[number],
            key=lambda row: to_int(value_of(row, "LapNumber")) or 0,
        )
        for index, row in enumerate(driver_rows):
            lap_number = to_int(value_of(row, "LapNumber"))
            start = to_timestamp(value_of(row, "LapStartDate"))
            if lap_number is None or start is None:
                continue
            duration = to_seconds(value_of(row, "LapTime"))
            if duration is None or duration <= 0:
                next_start = None
                if index + 1 < len(driver_rows):
                    next_start = to_timestamp(
                        value_of(driver_rows[index + 1], "LapStartDate")
                    )
                if next_start is not None:
                    duration = (next_start - start).total_seconds()
            if duration is not None and duration <= 0:
                duration = None
            if duration is None and index + 1 < len(driver_rows):
                raise SystemExit(
                    f"FastF1 lap {number}/{lap_number} has no duration and "
                    "is not the final lap"
                )
            rows.append(
                {
                    "driver_number": number,
                    "lap_number": lap_number,
                    "date_start": to_iso(start),
                    "lap_duration": duration,
                    "duration_sector_1": to_seconds(value_of(row, "Sector1Time")),
                    "duration_sector_2": to_seconds(value_of(row, "Sector2Time")),
                    "duration_sector_3": to_seconds(value_of(row, "Sector3Time")),
                    "i1_speed": to_number(value_of(row, "SpeedI1")),
                    "i2_speed": to_number(value_of(row, "SpeedI2")),
                    "st_speed": to_number(value_of(row, "SpeedST")),
                    "is_pit_out_lap": value_of(row, "PitOutTime") is not None,
                }
            )
    rows.sort(key=lambda row: (row["driver_number"], row["lap_number"]))
    return rows


def export_stints(session: Any) -> list[dict[str, Any]]:
    laps = session.laps
    if laps is None or laps.empty:
        return []
    grouped: dict[int, list[Any]] = {}
    for _, row in laps.iterrows():
        number = to_int(value_of(row, "DriverNumber"))
        lap_number = to_int(value_of(row, "LapNumber"))
        if number is None or lap_number is None or number <= 0 or lap_number <= 0:
            continue
        grouped.setdefault(number, []).append(row)

    stints: list[dict[str, Any]] = []
    for number in sorted(grouped):
        ordered = sorted(
            grouped[number],
            key=lambda row: to_int(value_of(row, "LapNumber")) or 0,
        )
        current: dict[str, Any] | None = None
        stint_number = 0
        previous: Any = None
        for row in ordered:
            lap_number = to_int(value_of(row, "LapNumber"))
            if lap_number is None:
                continue
            compound = (to_text(value_of(row, "Compound")) or "unknown").lower()
            tyre_life = to_int(value_of(row, "TyreLife"))
            stint_id = to_int(value_of(row, "Stint"))
            start_new = current is None
            if previous is not None:
                previous_pit = value_of(previous, "PitInTime") is not None
                previous_stint = to_int(value_of(previous, "Stint"))
                previous_compound = (
                    to_text(value_of(previous, "Compound")) or "unknown"
                ).lower()
                if previous_pit or compound != previous_compound:
                    start_new = True
                if (
                    stint_id is not None
                    and previous_stint is not None
                    and stint_id != previous_stint
                ):
                    start_new = True
            if start_new:
                if current is not None:
                    stints.append(current)
                stint_number += 1
                current = {
                    "driver_number": number,
                    "stint_number": stint_number,
                    "lap_start": lap_number,
                    "lap_end": lap_number,
                    "compound": compound,
                    "tyre_age_at_start": (
                        max(0, tyre_life - 1) if tyre_life is not None else 0
                    ),
                }
            else:
                assert current is not None
                current["lap_end"] = lap_number
            previous = row
        if current is not None:
            stints.append(current)
    return stints


def export_pit(session: Any, session_start: Any) -> list[dict[str, Any]]:
    laps = session.laps
    rows: list[dict[str, Any]] = []
    if laps is None or laps.empty:
        return rows
    for _, row in laps.iterrows():
        number = to_int(value_of(row, "DriverNumber"))
        lap_number = to_int(value_of(row, "LapNumber"))
        pit_in = to_iso(value_of(row, "PitInTime"), base=session_start)
        pit_out = to_iso(value_of(row, "PitOutTime"), base=session_start)
        if number is None or lap_number is None or pit_in is None:
            continue
        duration = None
        if pit_out is not None:
            duration = (
                pd.Timestamp(pit_out) - pd.Timestamp(pit_in)
            ).total_seconds()
        rows.append(
            {
                "driver_number": number,
                "lap_number": lap_number,
                "date": pit_in,
                "pit_duration": duration,
            }
        )
    rows.sort(key=lambda row: (row["date"], row["driver_number"]))
    return rows


def export_weather(session: Any, session_start: Any) -> list[dict[str, Any]]:
    weather = getattr(session, "weather_data", None)
    rows: list[dict[str, Any]] = []
    if weather is None or weather.empty:
        return rows
    for _, row in weather.iterrows():
        date_value = to_iso(value_of(row, "Time"), base=session_start)
        if date_value is None:
            continue
        rainfall = to_number(value_of(row, "Rainfall"))
        rows.append(
            {
                "date": date_value,
                "air_temperature": to_number(value_of(row, "AirTemp")),
                "track_temperature": to_number(value_of(row, "TrackTemp")),
                "rainfall": (
                    (1 if rainfall > 0 else 0)
                    if rainfall is not None
                    else None
                ),
                "humidity": to_number(value_of(row, "Humidity")),
                "wind_speed": to_number(value_of(row, "WindSpeed")),
                "wind_direction": to_number(value_of(row, "WindDirection")),
            }
        )
    return rows


def export_race_control(session: Any, session_start: Any) -> list[dict[str, Any]]:
    messages = getattr(session, "race_control_messages", None)
    rows: list[dict[str, Any]] = []
    if messages is None or messages.empty:
        return rows
    for _, row in messages.iterrows():
        date_value = to_iso(value_of(row, "Time"), base=session_start)
        message = to_text(value_of(row, "Message"))
        if date_value is None or message is None:
            continue
        rows.append(
            {
                "date": date_value,
                "driver_number": to_int(value_of(row, "DriverNumber")),
                "lap_number": to_int(value_of(row, "Lap")),
                "category": to_text(value_of(row, "Category")),
                "flag": to_text(value_of(row, "Flag")),
                "scope": to_text(value_of(row, "Scope")),
                "sector": to_int(value_of(row, "Sector")),
                "qualifying_phase": None,
                "message": message,
            }
        )
    rows.sort(key=lambda row: row["date"])
    return rows


def export_positions(session: Any) -> list[dict[str, Any]]:
    laps = session.laps
    if laps is None or laps.empty:
        return []
    seen: set[tuple[int, str]] = set()
    rows: list[dict[str, Any]] = []
    for _, row in laps.iterrows():
        number = to_int(value_of(row, "DriverNumber"))
        lap_number = to_int(value_of(row, "LapNumber"))
        position = to_int(value_of(row, "Position"))
        start = to_timestamp(value_of(row, "LapStartDate"))
        duration = to_seconds(value_of(row, "LapTime"))
        if (
            number is None
            or lap_number is None
            or position is None
            or position < 1
            or start is None
            or duration is None
            or duration <= 0
        ):
            continue
        completion = trim_timestamp(start + pd.Timedelta(seconds=duration))
        date_value = to_iso(completion)
        if date_value is None:
            continue
        key = (number, date_value)
        if key in seen:
            continue
        seen.add(key)
        rows.append(
            {
                "date": date_value,
                "driver_number": number,
                "position": position,
            }
        )
    rows.sort(key=lambda row: (row["date"], row["driver_number"]))
    return rows


def export_locations(session: Any) -> dict[str, list[dict[str, Any]]]:
    pos_data = getattr(session, "pos_data", None) or {}
    files: dict[str, list[dict[str, Any]]] = {}
    driver_numbers = sorted(
        {
            number
            for number in (
                to_int(driver)
                for driver in (getattr(session, "drivers", None) or [])
            )
            if number is not None
        }
    )
    for driver_number in driver_numbers:
        frame = pos_data.get(str(driver_number))
        if frame is None:
            frame = pos_data.get(driver_number)
        rows: list[dict[str, Any]] = []
        if frame is not None and not frame.empty:
            for _, row in frame.iterrows():
                date_value = to_iso(value_of(row, "Date"))
                x = to_number(value_of(row, "X"))
                y = to_number(value_of(row, "Y"))
                if date_value is None or x is None or y is None:
                    continue
                rows.append(
                    {
                        "driver_number": driver_number,
                        "date": date_value,
                        "x": x,
                        "y": y,
                    }
                )
        files[f"location_{driver_number}.json"] = rows
    return files


def value_of(obj: Any, key: str) -> Any:
    if obj is None:
        return None
    try:
        value = obj[key]
    except (KeyError, IndexError, TypeError):
        value = getattr(obj, key, None)
    if missing(value):
        return None
    return value


def missing(value: Any) -> bool:
    if value is None:
        return True
    try:
        result = pd.isna(value)
    except (TypeError, ValueError):
        return False
    try:
        return bool(result)
    except ValueError:
        return False


def to_timestamp(value: Any) -> Any | None:
    if value is None:
        return None
    if isinstance(value, pd.Timestamp):
        timestamp = value
    elif isinstance(value, (datetime, date)):
        timestamp = pd.Timestamp(value)
    elif isinstance(value, str):
        try:
            timestamp = pd.Timestamp(value)
        except (TypeError, ValueError):
            return None
    else:
        return None
    if pd.isna(timestamp):
        return None
    if timestamp.tzinfo is None:
        return timestamp.tz_localize("UTC")
    return timestamp.tz_convert("UTC")


def to_iso(value: Any, base: Any | None = None) -> str | None:
    if value is None:
        return None
    if isinstance(value, pd.Timedelta):
        if base is None:
            return None
        return to_iso(base + value)
    if isinstance(value, (datetime, date, str)):
        timestamp = to_timestamp(value)
    elif isinstance(value, pd.Timestamp):
        timestamp = to_timestamp(value)
    else:
        return None
    if timestamp is None:
        return None
    return timestamp.isoformat().replace("+00:00", "Z")


def trim_timestamp(value: Any) -> Any:
    # Keep millisecond precision so progress and position samples stay compact.
    return value.floor("ms") if hasattr(value, "floor") else value


def to_seconds(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, pd.Timedelta):
        seconds = value.total_seconds()
    elif hasattr(value, "total_seconds"):
        seconds = value.total_seconds()
    else:
        seconds = to_number(value)
        if seconds is None:
            return None
    if not math.isfinite(seconds):
        return None
    return round(seconds, 6)


def to_number(value: Any) -> float | None:
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return number


def to_int(value: Any) -> int | None:
    number = to_number(value)
    if number is None:
        return None
    return int(number)


def to_text(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def colour_or_none(value: Any) -> str | None:
    text = to_text(value)
    if text is None:
        return None
    text = text.removeprefix("#").upper()
    if len(text) != 6 or any(char not in "0123456789ABCDEF" for char in text):
        return None
    return text


def write_json(path: Path, payload: Any) -> None:
    temporary = path.with_suffix(f"{path.suffix}.tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2)
        handle.write("\n")
    temporary.replace(path)


if __name__ == "__main__":
    main()
