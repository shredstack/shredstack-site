# ShredStack fitness-profile import endpoint: contract for the PushPress MCP (link mode)

**Status:** contract, v1 (2026-12-10). Committed to the ShredStack repo; `tests/fitness-profile/contract-doc.test.ts` recomputes the worked example below and checks that every error code here matches the server, so this doc can't drift from the code.
**Server code:** `src/lib/fitness-profile/` (`signing.ts`, `import-handler.ts`) in the ShredStack site.
**Payload schema:** `shredstack.fitness-profile` 1.0, 1.1 (since 2026-12-11, D-145) or 1.2 (D-154), published at `https://www.shredstack.net/schemas/fitness-profile-1.0.json`, `https://www.shredstack.net/schemas/fitness-profile-1.1.json` and `https://www.shredstack.net/schemas/fitness-profile-1.2.json`. Each is checked against its own `schema_version`; any other version is `schema_rejected`. The endpoint itself is unchanged.

This document is everything the MCP needs to build link mode: sign a profile, POST it, and hand the member the one-time `claim_url`.

---

## 1. Endpoint

```
POST https://www.shredstack.net/api/fitness-profile/imports
```

- **Exactly this host and path**, over **HTTPS only** (TLS). Never plain HTTP.
- **Do not follow redirects.** Treat any 3xx as a failure (fall back to file mode, §8).
- Server-to-server only. Browsers and members never call it.

## 2. Headers (all required)

| Header | Format | Regex | Example |
|---|---|---|---|
| `Content-Type` | `application/json`, optionally `; charset=utf-8` | (media type check, case-insensitive) | `application/json` |
| `X-ShredStack-Timestamp` | Unix time in **seconds**, decimal ASCII digits only | `^[0-9]{1,12}$` | `1797012000` |
| `X-ShredStack-Sender` | Opaque per-member pseudonym, stable per member | `^[A-Za-z0-9_-]{16,128}$` | `snd_Qm9vbXRvd25BdGhsZXRlMDE` |
| `X-ShredStack-Signature` | `v1=` + 64 lowercase hex chars | `^v1=[0-9a-f]{64}$` | `v1=6de87dbbf5d83e9f09fb514295d9e782660ab443bd66dce554a677c51df2e3e0` |

**Sender derivation (recommended):** `"snd_" + base64url(HMAC-SHA256(mcp_sender_salt, member_id))[:32]`, where `mcp_sender_salt` is a secret only the MCP holds. It must be stable per member and must **never** be a raw PushPress id or an email. ShredStack stores only `sha256(sender)`, for rate limits.

**Body:** the bare `shredstack.fitness-profile` 1.0, 1.1 or 1.2 JSON (not the file-mode envelope), UTF-8, at most **2,097,152 bytes** (2 MiB) of raw body.

## 3. Signing

```
signing_input = ASCII(timestamp) + "." + ASCII(sender) + "." + raw_body_bytes
signature     = "v1=" + lowercase_hex( HMAC-SHA256( key = UTF-8 bytes of the shared secret, msg = signing_input ) )
```

- `timestamp` and `sender` are the exact header values.
- **The bytes signed are the bytes sent.** Serialize the profile once, sign those bytes, and send those same bytes. Never re-serialize between signing and sending. The server verifies the raw body before parsing it.
- The key is the shared secret's UTF-8 bytes, used as-is (not hex-decoded).
- Output is lowercase hex, prefixed with `v1=`.
- The server compares in constant time and accepts the current secret or, during a rotation, the previous one (§9).

### 3.1 Worked example

The example body is for signing only; as a profile it would fail schema validation (422).

<!-- signing-example:start -->
```
secret: shredstack-import-TEST-secret-not-for-production
timestamp: 1797012000
sender: snd_Qm9vbXRvd25BdGhsZXRlMDE
body: {"schema":"shredstack.fitness-profile","schema_version":"1.0"}
signature: v1=6de87dbbf5d83e9f09fb514295d9e782660ab443bd66dce554a677c51df2e3e0
```
<!-- signing-example:end -->

- `timestamp` 1797012000 is 2026-12-11T18:00:00Z.
- `body` is 62 bytes with no trailing newline.
- `signing_input` is `1797012000.snd_Qm9vbXRvd25BdGhsZXRlMDE.{"schema":"shredstack.fitness-profile","schema_version":"1.0"}`.

**Python** (reproduces the example):

```python
import hashlib, hmac

secret = "shredstack-import-TEST-secret-not-for-production"
timestamp = "1797012000"
sender = "snd_Qm9vbXRvd25BdGhsZXRlMDE"
body = b'{"schema":"shredstack.fitness-profile","schema_version":"1.0"}'

signing_input = timestamp.encode("ascii") + b"." + sender.encode("ascii") + b"." + body
signature = "v1=" + hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).hexdigest()
assert signature == "v1=6de87dbbf5d83e9f09fb514295d9e782660ab443bd66dce554a677c51df2e3e0"
```

**openssl** (reproduces the example):

```bash
printf '%s' '1797012000.snd_Qm9vbXRvd25BdGhsZXRlMDE.{"schema":"shredstack.fitness-profile","schema_version":"1.0"}' \
  | openssl dgst -sha256 -hmac 'shredstack-import-TEST-secret-not-for-production' -r | cut -d' ' -f1
# 6de87dbbf5d83e9f09fb514295d9e782660ab443bd66dce554a677c51df2e3e0  → prefix with "v1="
```

## 4. Clock skew

The timestamp must be within **±300 seconds** of the server's clock, in **both directions** (a timestamp 301 s in the past or 301 s in the future is rejected). A `401 stale_timestamp` response carries `server_time` (Unix seconds) so the MCP can log its clock drift. Always sign with the current time; never reuse a timestamp across retries.

## 5. Size cap

The raw body may be at most **2,097,152 bytes**. The server checks `Content-Length` and then reads with a hard cap, **before authentication**: an oversized body is a `413` whatever its headers say. (Size is checked first so the server never buffers an unbounded body.)

## 6. Check order and responses

The server runs these checks in order; **the first failure wins**:

| # | Check | Status | `code` |
|---|---|---|---|
| 1 | Secret not configured on ShredStack | 503 | `import_disabled` |
| 2 | `Content-Type` not JSON | 415 | `unsupported_media_type` |
| 3 | Body over 2,097,152 bytes | 413 | `payload_too_large` |
| 4 | Any `X-ShredStack-*` header missing or malformed | 401 | `missing_auth` |
| 5 | `abs(now − timestamp) > 300` s | 401 | `stale_timestamp` |
| 6 | Signature mismatch | 401 | `invalid_signature` |
| 7 | Same signature already seen in the last 24 h | 409 | `replayed_request` |
| 8 | Rate limit (10/h per sender, 300/h global) | 429 | `rate_limited` |
| 9 | Body not valid UTF-8 JSON | 400 | `invalid_json` |
| 10 | Schema (strict, shredstack.fitness-profile 1.0, 1.1 or 1.2, by `schema_version`) | 422 | `schema_rejected` |
| 11 | `consent.share_with_shredstack !== true` | 422 | `consent_required` |
| 12 | Stored | 201 | (none) |
| 13 | Anything unexpected | 500 | `server_error` |

Every response has `Cache-Control: no-store`. Every error has the same shape: `{ "error": { "code": "…", "message": "Human-readable sentence." } }`, plus the extra fields shown below. Ignore unknown response fields, and read `code`, not `message` (messages may be reworded).

### 201 Created

```json
{
  "claim_url": "https://www.shredstack.net/tools/fitness-test/import/q3VtZ0p9cF1hS2xB8rT4nW6yE0uI7oP5aD3fG1hJ2kL",
  "expires_at": "2026-12-11T18:30:00Z"
}
```

Use `claim_url` **verbatim**: never build it yourself. Its origin is the deployment that served the request (a ShredStack preview deployment hands out preview links); in production it is `https://www.shredstack.net`.

### 400 Bad Request

```json
{ "error": { "code": "invalid_json", "message": "The body isn't valid UTF-8 JSON." } }
```

### 401 Unauthorized (three codes)

```json
{ "error": { "code": "missing_auth", "message": "The X-ShredStack-Timestamp, X-ShredStack-Sender and X-ShredStack-Signature headers are required and must match their formats." } }
```

```json
{ "error": { "code": "stale_timestamp", "message": "X-ShredStack-Timestamp is more than 300 seconds from the server's clock. Sign again with the current time.", "server_time": 1797012000 } }
```

```json
{ "error": { "code": "invalid_signature", "message": "The signature doesn't match. Sign the exact bytes sent with the shared secret." } }
```

### 409 Conflict

```json
{ "error": { "code": "replayed_request", "message": "This signature was already used. Sign again with a fresh timestamp." } }
```

### 413 Payload Too Large

```json
{ "error": { "code": "payload_too_large", "message": "The profile is larger than 2097152 bytes." } }
```

### 415 Unsupported Media Type

```json
{ "error": { "code": "unsupported_media_type", "message": "Send the profile as application/json." } }
```

### 422 Unprocessable Content (two codes)

`schema_rejected` lists the first 50 issues. `path` is the dot-joined schema path, with array indices as numbers; `code` is the validator's issue code (e.g. `invalid_value`, `invalid_type`, `unrecognized_keys`, `too_small`).

```json
{
  "error": {
    "code": "schema_rejected",
    "message": "The profile doesn't match the shredstack.fitness-profile 1.0, 1.1 or 1.2 schema.",
    "issues": [
      { "path": "movements.0.exposures.3.confidence", "code": "invalid_value", "message": "Invalid option: expected one of \"high\"|\"medium\"|\"low\"" },
      { "path": "athlete", "code": "unrecognized_keys", "message": "Unrecognized key: \"name\"" }
    ],
    "issues_truncated": false
  }
}
```

```json
{ "error": { "code": "consent_required", "message": "consent.share_with_shredstack must be true: send only after the member agrees." } }
```

### 429 Too Many Requests

Also sends a `Retry-After: <seconds>` header with the same number.

```json
{ "error": { "code": "rate_limited", "message": "Too many profile imports. Wait for Retry-After seconds, or use the file instead.", "retry_after_seconds": 1200 } }
```

### 500 Internal Server Error

Never echoes the body or internals.

```json
{ "error": { "code": "server_error", "message": "Something went wrong on ShredStack's side. Retry once with a fresh signature, or use the file instead." } }
```

### 503 Service Unavailable

```json
{ "error": { "code": "import_disabled", "message": "Profile imports are not enabled on this server." } }
```

## 7. Rate limits

- **10 imports per hour per sender**, and **300 per hour across all senders**, over a sliding hour, enforced in Postgres.
- Requests that pass authentication but are then rejected (`400 invalid_json`, `422 schema_rejected`, `422 consent_required`) **count** toward the limit.
- A request answered with `429` is recorded (so it can't be replayed) but does not count, so waiting for `Retry-After` is enough.
- Unauthenticated requests (steps 1–6) are not recorded at all.
- The MCP's own limit (5/hour per member) is tighter, so in practice it trips first.

## 8. Retries and fallback

- **Retry once** on a `5xx` or a network error (timeout, connection reset), with a **fresh timestamp and a fresh signature**. Re-sending the same signed request gets `409 replayed_request`.
- **Never retry a `4xx`**, except `429` after waiting `Retry-After` seconds (and only if the member is still waiting; otherwise fall back).
- On any failure, **fall back to file mode**: return the profile JSON so Claude offers it as a file to upload at `https://www.shredstack.net/tools/fitness-test/import`.
- A `3xx` is a failure (don't follow it).

## 9. The claim link

- Lifetime: **30 minutes** from the 201 (`expires_at`), and **single use**.
- **Opening the link doesn't use it up**: the page shows a "Load my profile" button, and only pressing it claims the profile (so chat link previews can't burn it).
- On claim, the server copy is deleted in the same statement that reads it. Expired copies are swept on every import and claim, plus a daily job.
- If the claim response is lost in transit after the delete, the data is gone; the member asks Claude to send it again.
- Tell the member the link works once and expires in 30 minutes. Don't shorten, rewrite or pre-fetch it.

## 10. Secrets

- **`FITNESS_PROFILE_IMPORT_SECRET`** on ShredStack (Vercel env) and the **same value** in the MCP server's env, under the name the MCP spec picks.
- Generated by Sarah, never by code or an agent: at least 32 random bytes, e.g. `openssl rand -hex 32`. Used as UTF-8 text (§3).
- **Rotation:** set the new value as `FITNESS_PROFILE_IMPORT_SECRET` and the old one as `FITNESS_PROFILE_IMPORT_SECRET_PREVIOUS` on ShredStack, update the MCP, then remove `…_PREVIOUS`. While both are set, either signature is accepted.
- If ShredStack has no secret set, the endpoint answers `503 import_disabled` (fall back to file mode).

## 11. Privacy expectations

- The body must not contain names, emails, gym names or PushPress ids. The schema is strict (unknown fields are rejected) and workout ids must be salted hashes.
- `X-ShredStack-Sender` is a pseudonym; ShredStack stores only its sha256, with the signature's sha256 and a time, for 24 hours. No IP is stored.
- The profile is stored encrypted with a key derived from the claim token (AES-256-GCM, HKDF-SHA256); ShredStack's database holds only `sha256(token)`, so the stored copy can't be read without the link.
- Send only after the member has agreed in chat; set `consent.share_with_shredstack: true` only then. Leave `consent.contribute_to_community` false; the member chooses on ShredStack's consent card (since Phase 2c the site doesn't read this field: one yes/no per browser, D-055).

---

## Appendix: a signed request from the command line (local testing)

Run the site with a throwaway secret, then sign and POST a fixture. `--data-binary` sends the file's exact bytes, the same bytes the signature covers. The fixture must have `consent.share_with_shredstack: true`.

```bash
# Terminal 1: the site, with a throwaway secret for this process only (never a real one)
FITNESS_PROFILE_IMPORT_SECRET='shredstack-import-TEST-secret-not-for-production' npm run dev

# Terminal 2
SECRET='shredstack-import-TEST-secret-not-for-production'
BODY=tests/fixtures/fitness-profile/synthetic-full.json
TS=$(date +%s)
SENDER=snd_LocalDevTesterPseudonym01
SIG="v1=$( { printf '%s.%s.' "$TS" "$SENDER"; cat "$BODY"; } | openssl dgst -sha256 -hmac "$SECRET" -r | cut -d' ' -f1 )"
curl -sS -X POST http://localhost:3000/api/fitness-profile/imports \
  -H 'Content-Type: application/json' \
  -H "X-ShredStack-Timestamp: $TS" \
  -H "X-ShredStack-Sender: $SENDER" \
  -H "X-ShredStack-Signature: $SIG" \
  --data-binary @"$BODY"
# → {"claim_url":"http://localhost:3000/tools/fitness-test/import/<token>","expires_at":"…"}
```

Open the `claim_url` and press **Load my profile**.
