# FB Data Deletion API

## Endpoints

### `POST /api/data-deletion`
- Accepts `signed_request` in request body.
- Always returns HTTP 200 with:
  - `confirmation_code`
  - `url` for status polling.

### `GET /api/deletion-status?code=...`
- Returns deletion status for a confirmation code.
- Supports CORS preflight with `OPTIONS`.
- `Access-Control-Allow-Methods` is `GET, OPTIONS`.

## Testing

Run all tests with:

```bash
npm test
```
