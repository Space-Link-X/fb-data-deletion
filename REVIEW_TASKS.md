# Codebase Review Tasks

## 1) Typo fix task
**Issue found:** Inline comments in `api/data-deletion.js` contain non-English shorthand and symbols (for example `overwrite code chuẩn hơn`, `lưu Redis`, and `LUÔN trả response hợp lệ`) that make maintenance harder for English-only teams and include informal wording.

**Task:** Standardize inline comments in `api/data-deletion.js` to clear, professional English, and remove emoji/symbol slang.

**Definition of done:**
- All comments in `api/data-deletion.js` are concise English.
- Comment text matches implementation intent.
- No emoji or shout-case comments remain.

## 2) Bug fix task
**Issue found:** `parseSignedRequest` uses `crypto.timingSafeEqual(sig, expectedSig)` without checking buffer lengths first. If lengths differ, Node.js throws and request handling falls into the catch-all path, which still returns HTTP 200 with a generated confirmation code.

**Task:** Harden signed request validation by checking signature algorithm and signature length before `timingSafeEqual`, and fail safely with explicit invalid-signature handling.

**Definition of done:**
- Signed request payload algorithm is validated (expected `HMAC-SHA256`).
- Signature length mismatch is handled without throwing runtime errors.
- Invalid signatures are handled predictably and logged with clear reason.

## 3) Comment/docs discrepancy task
**Issue found:** In `api/deletion-status.js`, the API explicitly handles `OPTIONS`, but `Access-Control-Allow-Methods` is set to `GET` only.

**Task:** Align CORS response headers and behavior by documenting and/or returning accurate allowed methods (at minimum include `OPTIONS`, and consider documenting endpoint behavior in a README).

**Definition of done:**
- Header and actual method handling are consistent.
- Endpoint behavior is documented where operators expect it.
- CORS preflight behavior is verified.

## 4) Test improvement task
**Issue found:** Repository has API handlers but no test suite covering signature validation, Redis persistence flow, completion transition, or error paths.

**Task:** Add focused tests for both handlers using mocked Redis and deterministic time.

**Definition of done:**
- Tests cover valid and invalid signed request flows.
- Tests cover `processing` → `completed` transition when `completeAt` has passed.
- Tests cover missing query/body fields and non-POST/non-GET method cases.
- Tests run in CI with a single documented command.
