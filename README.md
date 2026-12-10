# FB Data Deletion API

## Endpoints

### `POST /api/data-deletion`
- Accepts `signed_request` in request body, verified with HMAC-SHA256.
- Secrets: `FB_APP_SECRET` (main app) plus optional `FB_APP_SECRETS`
  (comma-separated secrets of other Meta apps that use this same callback).
- Valid signature → HTTP 200 with `confirmation_code` and `url` for status polling
  (still 200 if storage fails).
- Missing/invalid `signed_request` or signature → HTTP 400, no confirmation code.

### `GET /api/deletion-status?code=...`
- Returns deletion status for a confirmation code.
- Supports CORS preflight with `OPTIONS`.
- `Access-Control-Allow-Methods` is `GET, OPTIONS`.

## Testing

Run all tests with:

```bash
npm test
```
