# NFC Attendance

Spring Boot 4 / Java 21 attendance service for a Chrome Web NFC reader. The secure
flow uses the card's hardware UID (a 4-byte MIFARE Classic UID by default). The
`/api/demo/normal/mark` endpoint intentionally demonstrates the insecure design
where a roll number stored in writable card data is trusted.

## Configuration

Set these environment variables in production (Render, TiDB, etc.):

| Variable | Purpose | Local default |
| --- | --- | --- |
| `DB_URL` | JDBC URL, for example `jdbc:mysql://host:4000/nfc_attendance` | `jdbc:mysql://localhost:3306/nfc_attendance` |
| `DB_USERNAME` | Database user | `root` |
| `DB_PASSWORD` | Database password | empty |
| `PORT` | HTTP port | `15004` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins allowed to call `/api/**` | `http://localhost:5173` |

`JPA_DDL_AUTO` (default `update`) and `DUPLICATE_WINDOW_SECONDS` (default `60`) are
also configurable. Never commit real credentials.

## API and curl examples

Replace `HOST` with `localhost:15004` or the deployed host.

### 1. Authorize a card (link UID to roll number)

```bash
curl -i -X POST http://HOST/api/cards/authorize \
  -H 'Content-Type: application/json' \
  -d '{"uid":"04A1B2C3","rollNumber":"21CS001"}'
```

Repeating the same pair is idempotent. Using a UID that is already linked to a
different roll number returns HTTP `409`.

### 2. Mark attendance securely (hardware UID only)

```bash
curl -i -X POST http://HOST/api/attendance/mark \
  -H 'Content-Type: application/json' \
  -d '{"uid":"04A1B2C3"}'
```

The response `status` is `ACCEPTED`, `DUPLICATE` (repeat within 60 seconds), or
`UNKNOWN` (the UID has not been authorized). Only the student linked to the UID is
credited.

### 3. Insecure flaw demo (trusts writable card data)

```bash
curl -i -X POST http://HOST/api/demo/normal/mark \
  -H 'Content-Type: application/json' \
  -d '{"rollNumber":"21CS001"}'
```

This endpoint accepts whatever roll number the card's writable data contains and
does not verify the hardware UID. The response is marked `NORMAL_TAG_INSECURE` and
includes an explicit warning. A rewritten card can therefore mark a friend present.
Use endpoint 2 for real attendance.

### Existing endpoints

`POST /api/tags` (legacy link), `POST /api/taps`, `GET /api/taps`, and
`GET /api/report?date=YYYY-MM-DD` remain available, as do the pages `/auth` and
`/report`.
