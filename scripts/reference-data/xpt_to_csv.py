#!/usr/bin/env python3
"""Convert a SAS transport (XPORT v5) file to CSV with the standard library only (no pandas).

Used by Phase 5 PR C reference data (docs/how-fit-are-you/reference-data.md) for NHANES, which publishes
its files as .xpt, so the TypeScript builder only ever reads CSV. Deterministic: the same .xpt gives
byte-identical CSV.

    python3 -I scripts/reference-data/xpt_to_csv.py <in.xpt> <out.csv> [--columns SEQN,RIAGENDR,...]

Numbers are written as integers when whole, else with Python's shortest round-trip repr. Missing values
(SAS ".", ".A"-".Z", "._") are written as empty fields. Character variables are written trimmed. With
--columns, only those variables are written, in that order (an unknown name fails).

Format: the SAS "Record Layout of a SAS Version 5 or 6 Data Set in SAS Transport (XPORT) Format"
(SAS Institute TS-140): 80-byte header records, 140-byte NAMESTR records, then fixed-width observations;
numbers are IBM System/370 floating point, big-endian, truncated to the variable's length.
"""
import csv
import struct
import sys

RECORD = 80
NAMESTR = 140
LIB_HEADER = b"HEADER RECORD*******LIBRARY HEADER RECORD!!!!!!!"
MEMBER_HEADER = b"HEADER RECORD*******MEMBER  HEADER RECORD!!!!!!!"
NAMESTR_HEADER = b"HEADER RECORD*******NAMESTR HEADER RECORD!!!!!!!"
OBS_HEADER = b"HEADER RECORD*******OBS     HEADER RECORD!!!!!!!"


def fail(msg):
    sys.stderr.write(f"xpt_to_csv: {msg}\n")
    sys.exit(1)


def ibm_to_float(b):
    """IBM 370 hex float (1-8 bytes, big-endian) -> float, or None for a SAS missing value."""
    b = b + b"\x00" * (8 - len(b))
    # Missing: first byte "." (0x2E), "_" (0x5F) or "A"-"Z", every other byte zero.
    if b[1:] == b"\x00" * 7 and (b[0] in (0x2E, 0x5F) or 0x41 <= b[0] <= 0x5A):
        return None
    sign = -1.0 if b[0] & 0x80 else 1.0
    exponent = (b[0] & 0x7F) - 64
    mantissa = int.from_bytes(b[1:], "big")
    if mantissa == 0:
        return 0.0
    return sign * (mantissa / float(1 << 56)) * (16.0 ** exponent)


def fmt(v):
    if v is None:
        return ""
    if v == int(v) and abs(v) < 1e15:
        return str(int(v))
    return repr(v)


def read_xpt(path):
    data = open(path, "rb").read()
    if not data.startswith(LIB_HEADER):
        fail(f"{path}: not a SAS XPORT file (no library header)")
    at = data.find(MEMBER_HEADER)
    if at < 0:
        fail(f"{path}: no member header")
    # The member header's columns 75-78 give the NAMESTR length (140, or 136 on VAX/VMS).
    namestr_len = int(data[at + 74 : at + 78])
    if namestr_len != NAMESTR:
        fail(f"{path}: NAMESTR length {namestr_len}, expected {NAMESTR}")
    if data.count(MEMBER_HEADER) != 1:
        fail(f"{path}: more than one member; this converter reads one data set per file")
    ns = data.find(NAMESTR_HEADER, at)
    if ns < 0:
        fail(f"{path}: no NAMESTR header")
    nvars = int(data[ns + 54 : ns + 58])
    pos = ns + RECORD
    variables = []
    for i in range(nvars):
        rec = data[pos + i * NAMESTR : pos + (i + 1) * NAMESTR]
        ntype, _nhfun, nlng, _nvar0 = struct.unpack(">hhhh", rec[0:8])
        name = rec[8:16].decode("ascii").strip()
        npos = struct.unpack(">i", rec[84:88])[0]
        variables.append({"name": name, "numeric": ntype == 1, "length": nlng, "pos": npos})
    obs = data.find(OBS_HEADER, pos)
    if obs < 0:
        fail(f"{path}: no OBS header")
    body = data[obs + RECORD :]
    width = sum(v["length"] for v in variables)
    rows = []
    for start in range(0, len(body) - width + 1, width):
        raw = body[start : start + width]
        # The last 80-byte record is padded with blanks; a row of only blanks is padding, not data.
        if raw == b" " * width:
            continue
        row = {}
        for v in variables:
            cell = raw[v["pos"] : v["pos"] + v["length"]]
            if v["numeric"]:
                row[v["name"]] = fmt(ibm_to_float(cell))
            else:
                row[v["name"]] = cell.decode("latin-1").strip()
        rows.append(row)
    return [v["name"] for v in variables], rows


def main(argv):
    if len(argv) not in (3, 5) or (len(argv) == 5 and argv[3] != "--columns"):
        fail("usage: xpt_to_csv.py <in.xpt> <out.csv> [--columns A,B,C]")
    names, rows = read_xpt(argv[1])
    columns = names
    if len(argv) == 5:
        columns = argv[4].split(",")
        unknown = [c for c in columns if c not in names]
        if unknown:
            fail(f"{argv[1]}: no variable named {', '.join(unknown)}")
    with open(argv[2], "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(columns)
        for r in rows:
            w.writerow([r[c] for c in columns])
    sys.stderr.write(f"xpt_to_csv: {argv[1]}: {len(rows)} rows, {len(columns)} of {len(names)} columns\n")


if __name__ == "__main__":
    main(sys.argv)
