#!/usr/bin/env python3
"""Vendor a pinned copy of the ShredStack Movement Library (movement_library_spec.md §9, Phase B).

Lives in the ShredStack site repo at tools/sync/ and is copied into the PushPress MCP repo
(scripts/sync_movement_library.py). Standard library only.

    uv run python scripts/sync_movement_library.py --version 2026.12
    uv run python scripts/sync_movement_library.py --verify          # offline: vendored files match LOCK.json

Sync:
  1. Downloads the bundle, its .sha256, the movement-library JSON Schema, and the
     fitness-profile JSON Schema the bundle pairs with (bundle.contracts.fitness_profile).
  2. Verifies the bundle checksum (fails loudly on a mismatch), then writes
       vendor/shredstack/movement-library-<version>.json
       vendor/shredstack/movement-library-<version>.schema.json
       vendor/shredstack/fitness-profile-<schema version>.json
  3. Updates vendor/shredstack/LOCK.json with { version, sha256, synced_at, ... }.

The MCP never fetches the library at runtime: it reads the vendored files named in LOCK.json.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_BASE_URL = "https://www.shredstack.net"
DEFAULT_VENDOR_DIR = "vendor/shredstack"
LIBRARY_ID = "shredstack.movement-library"
VERSION_RE = re.compile(r"^\d{4}\.(0[1-9]|1[0-2])(\.\d+)?$")
SCHEMA_VERSION_RE = re.compile(r"^\d+\.\d+$")
USER_AGENT = "shredstack-movement-library-sync/1.0"


class SyncError(Exception):
    pass


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310 (https/file only, see main)
            return response.read()
    except (urllib.error.URLError, OSError) as error:
        raise SyncError(f"couldn't download {url}: {error}") from error


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def parse_json(data: bytes, what: str) -> dict:
    try:
        value = json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise SyncError(f"{what} isn't valid JSON: {error}") from error
    if not isinstance(value, dict):
        raise SyncError(f"{what} isn't a JSON object")
    return value


def write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def dump_json(value: dict) -> bytes:
    return (json.dumps(value, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode("utf-8")


def resolve_version(base_url: str, version: str) -> str:
    if version != "latest":
        return version
    latest = parse_json(fetch(f"{base_url}/data/movement-library/latest.json"), "latest.json")
    resolved = latest.get("version")
    if not isinstance(resolved, str):
        raise SyncError("latest.json has no version")
    print(f"latest is {resolved}; pinning that version")
    return resolved


def sync(base_url: str, version: str, vendor_dir: Path, profile_version: str | None) -> dict:
    version = resolve_version(base_url, version)
    if not VERSION_RE.match(version):
        raise SyncError(f'version "{version}" must look like YYYY.MM or YYYY.MM.patch')

    bundle_url = f"{base_url}/data/movement-library/{version}.json"
    bundle_bytes = fetch(bundle_url)
    checksum_text = fetch(f"{base_url}/data/movement-library/{version}.sha256").decode("utf-8").strip()
    expected = checksum_text.split()[0].lower() if checksum_text else ""
    actual = sha256(bundle_bytes)
    if not re.fullmatch(r"[0-9a-f]{64}", expected):
        raise SyncError(f"{version}.sha256 doesn't hold a sha256 digest: {checksum_text!r}")
    if actual != expected:
        raise SyncError(
            "CHECKSUM MISMATCH for movement library "
            f"{version}\n  expected {expected} (from {version}.sha256)\n  got      {actual} (sha256 of {bundle_url})\n"
            "Nothing was written. Don't vendor this file; check the ShredStack deploy."
        )

    bundle = parse_json(bundle_bytes, f"{version}.json")
    if bundle.get("library") != LIBRARY_ID or bundle.get("version") != version:
        raise SyncError(
            f'{version}.json says library={bundle.get("library")!r} version={bundle.get("version")!r}; '
            f'expected {LIBRARY_ID!r} {version!r}'
        )
    paired = (bundle.get("contracts") or {}).get("fitness_profile")
    profile_version = profile_version or paired
    if not isinstance(profile_version, str) or not SCHEMA_VERSION_RE.match(profile_version):
        raise SyncError(f"no fitness-profile schema version (bundle.contracts.fitness_profile = {paired!r})")
    if paired and paired != profile_version:
        print(f"! warning: bundle {version} pairs with fitness-profile {paired}, but you asked for {profile_version}", file=sys.stderr)

    schemas = {
        f"movement-library-{version}.schema.json": f"{base_url}/schemas/movement-library-{version}.json",
        f"fitness-profile-{profile_version}.json": f"{base_url}/schemas/fitness-profile-{profile_version}.json",
    }
    schema_bytes: dict[str, bytes] = {}
    for name, url in schemas.items():
        data = fetch(url)
        schema = parse_json(data, url)
        schema_id = schema.get("$id", "")
        if not isinstance(schema_id, str) or not schema_id.endswith(url.split("/schemas/", 1)[1]):
            raise SyncError(f"{url} has $id {schema_id!r}, which doesn't match the file it was downloaded from")
        schema_bytes[name] = data

    files = {f"movement-library-{version}.json": bundle_bytes, **schema_bytes}
    for name, data in files.items():
        write_atomic(vendor_dir / name, data)
    lock = {
        "library": LIBRARY_ID,
        "version": version,
        "sha256": actual,
        "synced_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": bundle_url,
        "fitness_profile_schema_version": profile_version,
        "files": {name: sha256(data) for name, data in sorted(files.items())},
    }
    write_atomic(vendor_dir / "LOCK.json", dump_json(lock))
    return lock


def verify(vendor_dir: Path) -> dict:
    lock_path = vendor_dir / "LOCK.json"
    if not lock_path.exists():
        raise SyncError(f"{lock_path} doesn't exist; run a sync first")
    lock = parse_json(lock_path.read_bytes(), str(lock_path))
    problems = []
    for name, digest in (lock.get("files") or {}).items():
        path = vendor_dir / name
        if not path.exists():
            problems.append(f"{name} is missing")
        elif sha256(path.read_bytes()) != digest:
            problems.append(f"{name} doesn't match its sha256 in LOCK.json")
    bundle_name = f"movement-library-{lock.get('version')}.json"
    if (lock.get("files") or {}).get(bundle_name) != lock.get("sha256"):
        problems.append(f"LOCK.json sha256 doesn't match files[{bundle_name!r}]")
    if problems:
        raise SyncError("vendored movement library doesn't match LOCK.json:\n  " + "\n  ".join(problems))
    return lock


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Vendor a pinned ShredStack Movement Library bundle.")
    parser.add_argument("--version", help='library version to pin, e.g. 2026.12 (or "latest" to resolve and pin it)')
    parser.add_argument("--base-url", default=os.environ.get("SHREDSTACK_BASE_URL", DEFAULT_BASE_URL),
                        help=f"where to download from (default {DEFAULT_BASE_URL}; a Vercel preview URL or file:// path works too)")
    parser.add_argument("--vendor-dir", default=DEFAULT_VENDOR_DIR, help=f"default {DEFAULT_VENDOR_DIR}")
    parser.add_argument("--profile-schema-version", help="fitness-profile schema version (default: the one the bundle pairs with)")
    parser.add_argument("--verify", action="store_true", help="offline check that vendored files match LOCK.json")
    args = parser.parse_args(argv)

    vendor_dir = Path(args.vendor_dir)
    try:
        if args.verify:
            lock = verify(vendor_dir)
            print(f"✓ vendored movement library {lock['version']} matches LOCK.json")
            return 0
        if not args.version:
            parser.error("--version is required (or use --verify)")
        base_url = args.base_url.rstrip("/")
        if not (base_url.startswith("https://") or base_url.startswith("file://") or base_url.startswith("http://localhost")):
            parser.error("--base-url must be https://, file://, or http://localhost")
        lock = sync(base_url, args.version, vendor_dir, args.profile_schema_version)
    except SyncError as error:
        print(f"\n✗ {error}\n", file=sys.stderr)
        return 1
    print(f"✓ vendored movement library {lock['version']} (sha256 {lock['sha256']}) into {vendor_dir}")
    for name in lock["files"]:
        print(f"    {vendor_dir / name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
