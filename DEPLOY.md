# Deploying Cherish Wish on cherishwish.com

## Architecture

- **Frontend:** GitHub Pages at `https://cherishwish.com`
- **Backend:** Docker image `ghcr.io/extrange/baby-registry` served at
  `https://api.cherishwish.com` (Cloudflare-proxied CNAME to the backend host)
- **Database:** PostgreSQL 18 in a Docker Compose service on the backend host,
  with a persistent `pgdata/` volume
- **Uploads:** `uploads/` on the backend host

The frontend and backend are separate origins. The backend allows the
frontend origins through `ALLOWED_ORIGINS`, and the frontend resolves uploaded
images against `VITE_API_BASE`.

## DNS

Cloudflare zone: `cherishwish.com`.

GitHub Pages records (DNS only — do **not** proxy these, so GitHub can issue
the certificate):

| Type | Name | Content |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |
| CNAME | `www` | `extrange.github.io` |
| CNAME | `api` | `main.nicholaslyz.com` (Cloudflare proxy on) |

`api.cherishwish.com` proxies to the existing backend at `main.nicholaslyz.com`.
The backend reverse proxy must also accept the `api.cherishwish.com` hostname
and route it to the Cherish Wish container. For example:

- **Traefik:** add `Host(\`api.cherishwish.com\`)` to the existing router rule.
- **Caddy:** add `api.cherishwish.com` to the same site address list as
  `main.nicholaslyz.com`.
- **Nginx:** add `server_name api.cherishwish.com;` to the existing server block,
  or add a new block that proxies to the same upstream.

In the GitHub repository:

- **Settings → Pages → Custom domain:** `cherishwish.com`
- Enable **Enforce HTTPS**
- The build workflow deploys on every push to `main`

If GitHub asks for a domain-verification TXT record, add the record shown in
**Settings → Pages** to the `cherishwish.com` zone.

## Backend image

The workflow `.github/workflows/docker-image.yml` publishes:

- `ghcr.io/extrange/baby-registry:latest`
- `ghcr.io/extrange/baby-registry:<short-sha>`

Pull it on the backend server:

```bash
docker pull ghcr.io/extrange/baby-registry:latest
```

If the package is private, sign in first with a GitHub token that has
`read:packages`:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-username> --password-stdin
```

## Backend deployment

The repository includes `compose.yaml` with the API and PostgreSQL. Copy
`.env.example` to `.env`, set a strong `POSTGRES_PASSWORD`, then:

> If you have existing registries in `server/data/store.json`, run the one-time
> migration below **before** starting the app for the first time. Once the app
> has bootstrapped an empty database, the importer requires `--replace`.

```bash
docker compose pull
docker compose up -d
```

The API runs migrations automatically on boot. Postgres is only reachable on
the Compose network; it has no published port. Make sure the bind-mounted
uploads directory is writable by the container user:

```bash
mkdir -p uploads
sudo chown -R 1000:1000 uploads
```

```yaml
services:
  db:
    image: postgres:18-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: cherishwish
      POSTGRES_USER: cherishwish
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - ./pgdata:/var/lib/postgresql

  app:
    image: ghcr.io/extrange/baby-registry:latest
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      DATABASE_URL: postgres://cherishwish:${POSTGRES_PASSWORD}@db:5432/cherishwish
      # ...other environment variables...
    volumes:
      - ./uploads:/app/server/uploads
```

Use a URL-safe database password, or percent-encode special characters in
`DATABASE_URL`.

`SMTP_URL` is optional; without it the site still saves admin emails and the
success page falls back to opening the owner’s mail app. Once it is set,
wishes, RSVPs and gift/PayNow submissions notify the admin email saved in
Settings or on the success page.

For the ForwardEmail mailbox, use:

```env
SMTP_URL=smtps://noreply%40cherishwish.com:<mailbox-password>@smtp.forwardemail.net:465
EMAIL_FROM=Cherish Wish <noreply@cherishwish.com>
```

The same admin email is used for password recovery. Guests who provide an
email receive a copy of their wish/RSVP/gift confirmation.

`DEVELOPER_PASSWORD` only needs to be set when the database is first
bootstrapped; it is hashed into the `app_settings` table. Change it later from
`/developer` if needed.

### One-time migration from `store.json`

If the host has an existing JSON store, migrate it before the first app boot:

```bash
docker compose pull
docker compose stop app

# Put the legacy file next to compose.yaml, for example ./data/store.json
docker compose run --rm \
  -v "$PWD/data:/app/server/data:ro" \
  app node server/src/import-store.mjs \
  --file /app/server/data/store.json --dry-run

docker compose run --rm \
  -v "$PWD/data:/app/server/data:ro" \
  app node server/src/import-store.mjs \
  --file /app/server/data/store.json

docker compose up -d
```

The importer validates the JSON, inserts everything in one transaction, and
compares row counts before committing. If the database has already been
bootstrapped, it refuses unless `--replace` is passed. `--replace` deletes all
existing database rows, so use it only during a planned cutover.

Keep the original `server/data/store.json` and `uploads/` until the new
deployment has been verified. Uploaded images are still served from the
mounted `uploads/` directory; only the database moved.

The container listens on port `3000`. Put your existing reverse proxy in
front of it at `api.cherishwish.com` (and/or `main.nicholaslyz.com`), with
HTTPS and a request-body limit of at least `5m` for image uploads.

Verify:

```bash
curl https://api.cherishwish.com/api/health
# {"ok":true}

curl https://api.cherishwish.com/api/suggested-lists
# "count":19 for the baby essentials list

curl -H 'Origin: https://cherishwish.com' \
  -I https://api.cherishwish.com/api/health
# Access-Control-Allow-Origin: https://cherishwish.com
```

### Backups

The Docker volume is not a backup. Run a nightly dump and copy it off-host:

```bash
mkdir -p backups
docker compose exec -T db \
  pg_dump -U cherishwish -Fc cherishwish \
  > "backups/cherishwish-$(date +%F).dump"
```

Keep daily and weekly copies and test a restore occasionally:

```bash
docker compose exec -T db \
  pg_restore -U cherishwish -d cherishwish --clean --if-exists \
  < backups/cherishwish-2026-12-06.dump
```

Back up `uploads/` separately.

## Frontend build settings

The Pages workflow defaults to:

```text
VITE_API_BASE=https://api.cherishwish.com
VITE_PUBLIC_SITE_URL=https://cherishwish.com
```

Override it with the repository variable `VITE_API_BASE` if the backend
hostname changes.

The deployed `client/public/CNAME` is `cherishwish.com`.

## Split-origin behaviour

- API auth uses bearer tokens in `sessionStorage`; no cross-site cookies are
  needed.
- Uploaded PayNow QRs, item photos and backdrop photos are stored as
  `/uploads/...` paths and resolved against `VITE_API_BASE` in the browser.
- `ALLOWED_ORIGINS` must contain both `https://cherishwish.com` and
  `https://www.cherishwish.com`.
- If you change the frontend domain, update `ALLOWED_ORIGINS` on the backend.

## Security checklist

- Rotate the Cloudflare API token after setup — it was shared in chat.
- Change the developer password away from the default.
- Back up the Postgres database and `uploads/`, and keep backups off-host.
- Do not publish the Postgres port; only the app network should reach it.
- Keep `/developer` and `/r/:slug/admin` behind HTTPS only.
- Do not expose port `3000` publicly; keep it behind the reverse proxy.
