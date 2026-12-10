# Movement library sync (for the PushPress MCP repo)

`sync_movement_library.py` vendors a pinned copy of the ShredStack Movement Library into a consumer
repo. It's maintained here (the library's source of truth) and **copied** into the PushPress MCP repo
as `scripts/sync_movement_library.py`. Standard library only, Python 3.9+.

## In the MCP repo

    # Pin a version (downloads, verifies the sha256, writes vendor/shredstack/ + LOCK.json)
    uv run python scripts/sync_movement_library.py --version 2026.12

    # Before the version is deployed to www.shredstack.net, sync from a Vercel preview or a local checkout
    uv run python scripts/sync_movement_library.py --version 2026.12 --base-url https://<preview>.vercel.app
    uv run python scripts/sync_movement_library.py --version 2026.12 --base-url file:///path/to/shredstack-site/public

    # Offline check (tests / CI): vendored files still match LOCK.json
    uv run python scripts/sync_movement_library.py --verify

Writes:

    vendor/shredstack/movement-library-2026.12.json          the bundle, byte-identical to the published file
    vendor/shredstack/movement-library-2026.12.schema.json   its JSON Schema
    vendor/shredstack/fitness-profile-1.0.json               the import contract the bundle pairs with
    vendor/shredstack/LOCK.json                              { version, sha256, synced_at, source, files }

A checksum mismatch exits 1 and writes nothing. The MCP must **never fetch the library at runtime**;
it reads the vendored files that LOCK.json names.

## Published URLs

- `https://www.shredstack.net/data/movement-library/<version>.json` (+ `.sha256`), immutable
- `https://www.shredstack.net/data/movement-library/latest.json` (5-minute cache)
- `https://www.shredstack.net/schemas/movement-library-<version>.json`
- `https://www.shredstack.net/schemas/fitness-profile-1.0.json`

## Keeping the copy in sync

If you change this script, copy it to the MCP repo again. Tests here
(`tests/movement-library/sync.test.ts`) run it against this repo's `public/` folder.
