"""Version-two profile/payment contract. No network or optional dependencies."""
import math
import re
from datetime import date


def exact(value, keys):
    return isinstance(value, dict) and value.keys() == set(keys.split())


def number(value, maximum=10_000_000):
    return type(value) in (int, float) and math.isfinite(value) and 0 <= value <= maximum


def integer(value, maximum):
    return number(value, maximum) and int(value) == value


def valid_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[1-9]\d{3}-\d{2}-\d{2}", value):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def valid_month(value):
    return isinstance(value, str) and bool(re.fullmatch(r"[1-9]\d{3}-(?:0[1-9]|1[0-2])", value))


def rates(value):
    if not isinstance(value, dict):
        return False
    keys = sorted(value, key=lambda item: int(item) if isinstance(item, str) and item.isdigit() else 10**9)
    return (3 <= len(keys) <= 1000
            and all(key == str(index + 1) for index, key in enumerate(keys))
            and all(number(v) for v in value.values()))


def valid_profile(p):
    required = "mode schedule workDays offDays anchor hourlyRate shiftRate rates overtimeEnabled overtimeRate waitingEnabled waitingRate waitingMode th1 th2 salaryDay advanceDay balanceMethod onboarded"
    optional = {"tripPricingMode", "tripRate"}
    return (isinstance(p, dict) and set(p).issubset(set(required.split()) | optional) and set(required.split()).issubset(p)
            and p["mode"] in ("route", "hourly", "shift", "trip") and p["schedule"] in ("legacy", "cycle", "manual")
            and integer(p["workDays"], 366) and p["workDays"] > 0 and integer(p["offDays"], 366)
            and valid_date(p["anchor"]) and rates(p["rates"])
            and all(number(p[k]) for k in ("hourlyRate", "shiftRate", "overtimeRate", "waitingRate"))
            and ("tripPricingMode" not in p or p["tripPricingMode"] in ("fixed", "individual"))
            and ("tripRate" not in p or number(p["tripRate"]))
            and all(type(p[k]) is bool for k in ("overtimeEnabled", "waitingEnabled", "onboarded"))
            and p["waitingMode"] in ("departure", "hours") and number(p["th1"], 24) and number(p["th2"], 24)
            and integer(p["salaryDay"], 31) and p["salaryDay"] > 0
            and integer(p["advanceDay"], 31) and p["advanceDay"] > 0 and p["balanceMethod"] in ("cash", "card"))


def valid_tariff(t):
    required = "mode hourlyRate shiftRate rates overtimeRate waitingRate waitingMode th1 th2"
    optional = {"tripPricingMode", "tripRate"}
    return (isinstance(t, dict) and set(t).issubset(set(required.split()) | optional) and set(required.split()).issubset(t)
            and t["mode"] in ("route", "hourly", "shift", "trip") and rates(t["rates"])
            and all(number(t[k]) for k in ("hourlyRate", "shiftRate", "overtimeRate", "waitingRate"))
            and ("tripPricingMode" not in t or t["tripPricingMode"] in ("fixed", "individual"))
            and ("tripRate" not in t or number(t["tripRate"]))
            and t["waitingMode"] in ("none", "hours", "departure") and number(t["th1"], 24) and number(t["th2"], 24))


def valid_entry(e):
    required = "done hours overtimeHours waitingHours route tariff departure shift after"
    optional = {"tripAmounts"}
    return (isinstance(e, dict) and set(e).issubset(set(required.split()) | optional) and set(required.split()).issubset(e)
            and type(e["done"]) is bool and type(e["after"]) is bool
            and type(e["route"]) is int and 1 <= e["route"] <= 1000
            and type(e["shift"]) in (int, float) and e["shift"] in (1, 2)
            and isinstance(e["departure"], str) and (not e["departure"] or re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", e["departure"]))
            and all(number(e[k], 24) for k in ("hours", "overtimeHours", "waitingHours"))
            and e["hours"] + e["overtimeHours"] + e["waitingHours"] <= 24 and valid_tariff(e["tariff"])
            and ("tripAmounts" not in e or isinstance(e["tripAmounts"], list) and len(e["tripAmounts"]) == e["route"] and all(number(v) for v in e["tripAmounts"]))
            and (e["done"] or e["hours"] + e["overtimeHours"] + e["waitingHours"] == 0))


def valid_payments(payments):
    if not isinstance(payments, dict):
        return False
    for key, p in payments.items():
        if not (isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9-]{8,80}", key)
                and exact(p, "date month kind method amountCents") and valid_date(p["date"]) and valid_month(p["month"])
                and p["kind"] in ("advance", "salary", "other") and p["method"] in ("cash", "card")
                and integer(p["amountCents"], 10**12) and p["amountCents"] > 0):
            return False
    return True


def legacy_base(data):
    if not (exact(data, "version settings days profile payments") and type(data["version"]) is int and data["version"] == 2
            and valid_profile(data["profile"]) and valid_payments(data["payments"]) and isinstance(data["days"], dict)):
        raise ValueError("Invalid worklog v2")
    days = {}
    for key, rec in data["days"].items():
        if isinstance(rec, dict) and "entry" in rec:
            if not (exact(rec, "date entry") and rec["date"] == key and valid_entry(rec["entry"])):
                raise ValueError("Invalid work entry")
            days[key] = {"date": key}
        else:
            days[key] = {k: v for k, v in rec.items() if k != "tariffSettings"} if isinstance(rec, dict) else rec
    return {"version": 1, "settings": data["settings"], "days": days}
