#!/usr/bin/env python3
"""Convert one sheet of an .xlsx file to CSV with the standard library only (no openpyxl).

Used by Phase 2a reference data (claude_instructions/how_fit_are_you_tool/phase-2a-reference-data-spec.md)
for sources that publish .xlsx, so the TypeScript builder only ever reads CSV. Deterministic: the same
.xlsx gives byte-identical CSV. Numbers are written as Excel stores them (no locale, no formatting);
dates stay as Excel serial numbers.

    python3 -I scripts/reference-data/xlsx_to_csv.py <in.xlsx> <out.csv> [--sheet Sheet1]
"""
import csv
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def col_index(ref: str) -> int:
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def shared_strings(z: zipfile.ZipFile) -> list:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    return ["".join(t.text or "" for t in si.iter(f"{{{NS['m']}}}t")) for si in root.findall("m:si", NS)]


def sheet_path(z: zipfile.ZipFile, name: str) -> str:
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    targets = {r.get("Id"): r.get("Target") for r in rels}
    for s in wb.find("m:sheets", NS):
        if s.get("name") == name:
            target = targets[s.get(REL_NS)].lstrip("/")
            return target if target.startswith("xl/") else "xl/" + target
    raise SystemExit(f"no sheet named {name!r}")


def main() -> None:
    args = sys.argv[1:]
    sheet = "Sheet1"
    if "--sheet" in args:
        i = args.index("--sheet")
        sheet = args[i + 1]
        del args[i : i + 2]
    src, dst = args
    z = zipfile.ZipFile(src)
    strings = shared_strings(z)
    root = ET.fromstring(z.read(sheet_path(z, sheet)))
    rows = []
    for row in root.iter(f"{{{NS['m']}}}row"):
        cells = {}
        for c in row.findall("m:c", NS):
            t = c.get("t")
            v = c.find("m:v", NS)
            if t == "s" and v is not None:
                val = strings[int(v.text)]
            elif t == "inlineStr":
                val = "".join(x.text or "" for x in c.iter(f"{{{NS['m']}}}t"))
            else:
                val = v.text if v is not None and v.text is not None else ""
            cells[col_index(c.get("r"))] = val
        width = max(cells) + 1 if cells else 0
        rows.append([cells.get(i, "") for i in range(width)])
    width = max((len(r) for r in rows), default=0)
    with open(dst, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        for r in rows:
            w.writerow(r + [""] * (width - len(r)))


if __name__ == "__main__":
    main()
