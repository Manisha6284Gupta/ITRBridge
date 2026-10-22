#!/usr/bin/env python3
"""Batch oracle runner for ITRBridge golden snapshots.

Reads {"cases": [{"id", "input", "today"}]} on stdin, calls itr-wala's
compute(inp, today) with a pinned today per case, and writes
{"engine_version", "cases": [{"id", "result"}]} on stdout.
Any oracle error is loud: non-zero exit, nothing to snapshot.
"""
import json
import sys
from datetime import date
from pathlib import Path

ORACLE_DIR = Path(r"C:\AI\learning\itr-wala\skills\itr-wala\scripts")
sys.path.insert(0, str(ORACLE_DIR))

try:
    from tax_engine import compute
except Exception as exc:  # noqa: BLE001 - fail loudly with the real reason
    sys.stderr.write(f"oracle_run: cannot import tax_engine from {ORACLE_DIR}: {exc}\n")
    sys.exit(2)


def main() -> None:
    try:
        request = json.load(sys.stdin)
    except Exception as exc:  # noqa: BLE001
        sys.stderr.write(f"oracle_run: invalid JSON on stdin: {exc}\n")
        sys.exit(2)

    cases = request.get("cases")
    if not isinstance(cases, list) or not cases:
        sys.stderr.write('oracle_run: expected a non-empty {"cases": [...]} on stdin\n')
        sys.exit(2)

    results = []
    engine_version = None
    for case in cases:
        case_id = case.get("id", "?")
        try:
            today = date.fromisoformat(case["today"])
        except Exception as exc:  # noqa: BLE001
            sys.stderr.write(f"oracle_run[{case_id}]: invalid today: {exc}\n")
            sys.exit(2)
        try:
            result = compute(case["input"], today)
        except Exception as exc:  # noqa: BLE001
            sys.stderr.write(f"oracle_run[{case_id}]: {exc}\n")
            sys.exit(3)
        if engine_version is None:
            engine_version = result.get("engine_version")
        elif result.get("engine_version") != engine_version:
            sys.stderr.write(f"oracle_run[{case_id}]: engine version changed mid-run\n")
            sys.exit(3)
        results.append({"id": case_id, "result": result})

    json.dump({"engine_version": engine_version, "cases": results}, sys.stdout,
              ensure_ascii=False)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
