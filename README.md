# Cherish Wish

A public multi-tenant baby registry called **Cherish Wish**: anyone can create
a registry at `/`, share a unique `/r/:slug` URL, and optionally protect that
URL with a guest password. Each registry has its own admin password and admin
area. A separate developer dashboard at `/developer` gives the site owner a full
overview of every registry, its wishes, gifts, RSVPs and contributions.

The Cherish Wish mark lives in `client/public/cherish-wish-logo.svg` (with a
PNG touch icon alongside it) and is used in the site header, private gate and
favicon.

## Public flow

- **Landing page at `/`** — an acquisition page with a hero and a live preview.
  The preview updates as names, dates, event details, guesses, theme and the
  mini baby-registry layout change in the builder.
- **Create a registry** — parent names, baby name, URL slug, expecting
  (date-only EDD countdown) or born (birthday + age), optional
  celebration/RSVP, a private-URL checkbox with a guest password, admin
  password, a registry starting choice (**Suggested list** or **Add later**),
  a single-colour theme picker that generates a single-tone palette, and an
  optional wishes-backdrop photo.
- **Registry page at `/r/:slug`**:
  - the chosen colour palette applied across the whole page
  - `[Mother] & [Father]’s Baby — A Collection of Cherished Wishes`
  - a moving wish carousel directly below the title, with team guess cards
    beside it when enabled
  - compact EDD countdown, or birthday and current age
  - optional celebration countdown + RSVP
  - wish popup with optional Team Boy/Girl and birthday guesses while expecting
    (both off by default and configurable at creation)
  - a **Baby Registry** with the **Surprise Us** card in the same grid, PayNow
    QR or phone contributions, parent-created cards, quantities, values as the
    lowest unit price, and live tracking of what’s been gifted and what’s still
    needed. Gifts are always welcomed.
- **Guest password** — only requested when the creator ticks the private
  registry option. Visitors must enter it before the registry state/API is
  available. The visitor token is scoped to that registry URL and lasts 24
  hours in the browser tab.
- **Admin password** — required at creation, used at `/r/:slug/admin`.
  Admins can change it later, and can add/remove the guest password.

## Developer overview

`/developer` (also `/admin` for convenience) is password-protected and shows:

- every registry with its URL, phase, event, access state, wishes, RSVPs,
  contributions, pending PayNow, and creation date
- a full detail view of any registry: config, gift cards, contributions,
  wishes (including legacy gift-attached wishes), and RSVPs
- **Open admin** — impersonate a tenant admin without knowing its password
- delete a registry
- change the developer password
- create a new registry

Set the initial developer password with the `DEVELOPER_PASSWORD` environment
variable on first boot. If unset, the initial default is `admin123` — change it
in the developer dashboard immediately.

## Per-registry admin areas

Sign in at `/r/:slug/admin` with that registry’s admin password.

- **Settings** — the same family, story, privacy and design flow as the landing
  page, with a live preview and public/admin URLs at the top
- **Registry & Contributions** — PayNow QR/phone/default contribution, registry
  tracker summary, permanent Surprise card copy, add/edit/delete items with
  product-link auto-fill, and the contribution/PayNow tracker
- **Event & RSVPs Collected** — baby shower / 1st month / 100 days / other,
  date, location, RSVP toggle, list and totals
- **Wishes Collected** — headline/subtext, Team Boy/Girl and birthday guess
  toggles (both off by default), moderation

## Data & security

- Data lives in PostgreSQL. The schema is versioned in `server/migrations/`
  and applied automatically on API start.
- `server/data/store.json` is only a legacy import source now; it is not read
  or written at runtime.
- Passwords are hashed with salted **scrypt**. Legacy sha256 admin hashes are
  verified and upgraded on successful sign-in.
- Session tokens are random, scoped (`visitor`, `admin`, `developer`), expire
  after 24 hours, and are stored in Postgres as SHA-256 hashes. The browser
  keeps the raw token in `sessionStorage`.
- Registry admin tokens only work for their own slug. The developer token can
  access any tenant admin by design.
- Gift cards show the lowest unit price, rounded to whole dollars for display,
  and the public registry is sorted by price. Fully gifted items move to the
  bottom and use the registry theme colour.
- Product-link auto-fill reads public page metadata and JSON-LD to suggest the
  item name, image and lowest price; every field can still be edited manually.
  Stores that block server-side reads can be entered by hand.

## Local development

Node ≥ 20 (the runtime image is node:24-alpine) and Docker.

```sh
npm ci
npm --prefix server ci
npm --prefix client ci

# Start a local Postgres (or use `docker compose up db`)
docker run --rm -d --name cherishwish-db \
  -e POSTGRES_USER=cherishwish \
  -e POSTGRES_PASSWORD=devpass \
  -e POSTGRES_DB=cherishwish \
  -p 127.0.0.1:5432:5432 postgres:18-alpine

export DATABASE_URL=postgres://cherishwish:devpass@127.0.0.1:5432/cherishwish
npm run dev        # vite on :5173, API on :3000 (proxied in vite.config.mjs)
```

Migrations run automatically when the API starts. Open
`http://localhost:5173/` to create a registry, `/developer` for the developer
dashboard.

To import an existing JSON store locally:

```sh
node server/src/import-store.mjs --file server/data/store.json
```

## Checks & hooks

- `npm run lint` — ESLint flat config (`eslint.config.mjs`)
- `npm test` — Vitest; database tests run when `TEST_DATABASE_URL` is set
- `npm run check` — both
- NixOS / devenv users: `devenv up` gives a shell with node 22 and pre-commit;
  hooks (eslint, vitest, actionlint, gitleaks, hygiene checks) install on shell
  entry via cachix/git-hooks.nix, and `devenv test` runs them all.

```sh
TEST_DATABASE_URL=postgres://cherishwish:devpass@127.0.0.1:5432/cherishwish npm test
```

## Deployment topology

Two independent artifacts:

1. **Frontend — GitHub Pages** at `https://cherishwish.com`:
   `.github/workflows/pages.yml` builds `client/dist` and deploys it. DNS uses
   GitHub Pages apex A/AAAA records and a `www` CNAME to `extrange.github.io`.
   The SPA calls the API at `https://api.cherishwish.com` by default; set the
   repo variable `VITE_API_BASE` to override that origin. The build also emits
   `404.html`, so direct `/r/:slug` links resolve to the SPA on GitHub Pages.

2. **Backend — Docker image** at `ghcr.io/extrange/baby-registry`:
   `.github/workflows/docker-image.yml` builds on every push to `main` using
   the root `Dockerfile`. It serves the API at `https://api.cherishwish.com`,
   which is a Cloudflare-proxied CNAME to the backend host. Run it with
   `compose.yaml`, which also starts PostgreSQL. Bind-mount `uploads/`, set
   `DATABASE_URL`, and set
   `ALLOWED_ORIGINS=https://cherishwish.com,https://www.cherishwish.com` so the
   split frontend can call the API. Set `SMTP_URL` and `EMAIL_FROM` to enable
   admin email notifications; `PUBLIC_SITE_URL` defaults to
   `https://cherishwish.com`. Bearer-token auth means no cookies are shared
   between the two origins. Uploaded `/uploads/...` paths are resolved against
   `VITE_API_BASE` by the frontend.

The multi-tenant routes (`/r/:slug`, `/r/:slug/admin`, `/developer`) need a
root-domain deployment. For a GitHub Pages project subpath, set
`VITE_BASE_PATH=/repo-name/` at build time.

## Migration from the single-registry version

The JSON importer normalizes old stores before inserting them. An old
single-registry store becomes one registry:

- slug derived from the parent names (e.g. `aurora-elias`)
- old admin password preserved and moved to the registry
- old public URL becomes `/r/aurora-elias` (still public — no guest password)
- old admin URL becomes `/r/aurora-elias/admin`
- old gift claims, wishes, RSVPs and events are retained; gift-attached wishes
  still appear on the wish wall and in the developer overview
- old preset theme names are mapped to an equivalent single theme colour

`/` is now the public creation page, and `/admin` now opens the developer
dashboard.
