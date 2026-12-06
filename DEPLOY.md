# Deploying Cherish Wish on cherishwish.com

## Architecture

- **Frontend:** GitHub Pages at `https://cherishwish.com`
- **Backend:** Docker image `ghcr.io/extrange/baby-registry` served at
  `https://main.nicholaslyz.com`
- **Data:** persistent `server/data/store.json` and `server/uploads/` on the
  backend host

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

`main.nicholaslyz.com` is hosted separately and is already the backend
hostname. Do not point it at GitHub Pages.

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

Example `docker-compose.yml`:

```yaml
services:
  cherish-wish:
    image: ghcr.io/extrange/baby-registry:latest
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      NODE_ENV: production
      PORT: 3000
      DEVELOPER_PASSWORD: choose-a-strong-password
      ALLOWED_ORIGINS: https://cherishwish.com,https://www.cherishwish.com
    volumes:
      - ./data:/app/server/data
      - ./uploads:/app/server/uploads
```

`DEVELOPER_PASSWORD` only needs to be set on the first boot; it is hashed into
`server/data/store.json`. Change it later from `/developer` if needed.

The container listens on port `3000`. Put your existing reverse proxy in
front of it at `main.nicholaslyz.com`, with HTTPS and a request-body limit of
at least `5m` for image uploads.

Verify:

```bash
curl https://main.nicholaslyz.com/api/health
# {"ok":true}

curl -H 'Origin: https://cherishwish.com' \
  -I https://main.nicholaslyz.com/api/health
# Access-Control-Allow-Origin: https://cherishwish.com
```

## Frontend build settings

The Pages workflow defaults to:

```text
VITE_API_BASE=https://main.nicholaslyz.com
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
- Back up `data/store.json` and `uploads/`.
- Keep `/developer` and `/r/:slug/admin` behind HTTPS only.
- Do not expose port `3000` publicly; keep it behind the reverse proxy.
