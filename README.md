# Pagecast

**The open publish button for coding agents.** Preview HTML, Markdown, and
static mini apps locally, then publish them to a link you own — from Pi,
OpenCode, Command Code, Amp, Claude Code, Codex, or any Agent Skills or MCP
harness.

Free and open source (MIT). Your Cloudflare account, your domain, no Pagecast
account.

**Site:** <https://pagecasthq.pages.dev/> ·
**Skill:** [`publish-report`](https://www.skills.sh/amal-david/pagecast/publish-report) ·
**Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)

<p align="center">
  <img src="media/screenshots/workbench.png" alt="Pagecast workbench: page list, live preview, and published link on a custom domain" width="920">
</p>

## Why Pagecast

Claude Artifacts and Codex Sites are good ideas that stop at the vendor's
door: one assistant, one domain, one set of sharing rules. Pagecast gives any
harness the same publish button and puts the page on your Cloudflare account.

| | Claude Artifacts | Codex / ChatGPT Sites | Pagecast |
| --- | --- | --- | --- |
| **Works from** | Claude | Codex and ChatGPT | Pi, OpenCode, Command Code, Amp, Claude Code, Codex, any Agent Skills or MCP harness |
| **Hosting** | claude.ai | OpenAI-managed | Your Cloudflare Pages project, or your own Pagecast Worker |
| **Cost** | Tied to a Claude plan | Paid ChatGPT plans | Free, open source; fits Cloudflare's free tiers |
| **Custom domain** | No | Vendor-managed | Pages custom domain built in; Worker custom domains via Cloudflare |
| **Access** | Vendor sharing + sign-in | Workspace or public sharing | Unlisted by default; password and expiry on Pages; password, allowlist and grants on a Worker |
| **After publishing** | Unpublish from chat | Managed in ChatGPT | Re-sync same URL, rename, deploy history; or Worker versions, rollback, review, remote MCP |

Vendor details reflect public documentation as of December 2026 and can
change. Pagecast is not affiliated with Anthropic, OpenAI, or Cloudflare.

## Two backends

Pages is the default and stays simple. The optional Pagecast Worker (beta)
handles links that need versioning, access control, or a team. Existing Pages
links never move automatically — Worker delivery sits beside them and leaves
the Pages URL live.

| | Cloudflare Pages (default) | Pagecast Worker (beta, opt-in) |
| --- | --- | --- |
| **Setup** | Wrangler OAuth in the app | Deploy `worker/`, connect a scoped token |
| **Storage** | Whole-site Pages deployments | Immutable R2 files, D1 metadata |
| **History** | Deployment snapshots | Versions, activation, rollback |
| **Access** | Unlisted, edge password, expiry, revoke | Public, unlisted, password, allowlist, grants, expiry |
| **Team** | Local operator | Organizations, members, comments, reviews, approvals, presence |
| **Operations** | Optional Activity Worker | Analytics, audit, signed webhooks, Queue/Cron jobs |
| **Agents** | Local stdio MCP | Local stdio MCP + authenticated remote HTTP MCP (56 tools) |
| **Custom domain** | `pagecast pages domain add <host>` | Operator-configured; `CONTENT_ORIGIN` required for protected links |

Worker publishing is a beta; live deployment, Cloudflare Access, and custom
domains are operator actions. See [worker/README.md](worker/README.md).

## Quick Start

Requires Node.js 20.19+ and a Cloudflare account. No global install:

```sh
npx pagecast
```

This starts the local app and opens the admin UI:

- Admin UI — `http://pagecast.localhost:4173`
- Local preview/public origin — `http://pagecast.localhost:4174`
- Pagecast Home — `~/.pagecast/home/`
- Workspace metadata — `.pagecast/`

Confirm the suggested Home subdomain and click **Connect Cloudflare** — Pagecast
runs Wrangler's scoped browser OAuth flow (Cloudflare labels the app
**Wrangler**) and resumes setup. Headless setup:

```sh
npx pagecast pages setup --project your-pagecast-home
```

Run in the background, or (macOS) add a login service and local-only URL:

```sh
npx pagecast background start && npx pagecast open
npx pagecast setup-local-url
```

**Upgrading from 0.7:** stop and restart running Pagecast processes
(`npx pagecast@0.8.0 background stop`; reinstall the login service with
`npx pagecast@0.8.0 background service install` if you use it). Saved
publications and URLs are kept. From a source checkout, run `npm run build:native`
first. Worker delivery is opt-in: deploy `worker/`, then connect it in
**Settings → Pagecast Worker**.

## Use From Your Harness

Install the portable Agent Skill with the Skills CLI:

```sh
npx skills add https://github.com/amal-david/pagecast --skill publish-report -g
# or name harnesses:
npx skills add https://github.com/amal-david/pagecast --skill publish-report -g \
  -a pi -a opencode -a command-code -a amp -a codex -a claude-code
```

Or copy the skill folder into the shared `~/.agents/skills/` directory:

```sh
git clone --depth 1 https://github.com/Amal-David/pagecast.git /tmp/pagecast
mkdir -p ~/.agents/skills
cp -R /tmp/pagecast/.codex/skills/publish-report ~/.agents/skills/
```

| Harness | Skill locations | Invoke |
| --- | --- | --- |
| **Pi** | `~/.agents/skills/`, `~/.pi/agent/skills/`, `.agents/skills/`, `.pi/skills/` | Ask or `/skill:publish-report` |
| **OpenCode** | `~/.agents/skills/`, `~/.config/opencode/skills/`, `.opencode/skills/` | Ask, or mention the skill |
| **Command Code** | `~/.agents/skills/`, `~/.commandcode/skills/`, `.commandcode/skills/` | Ask or `/publish-report` |
| **Amp** | `~/.agents/skills/`, `~/.config/agents/skills/`, `.agents/skills/` | Ask; or `amp skill add <path-to-skill> --global` |
| **Claude Code** | `~/.claude/skills/`, `.claude/skills/`, or the plugin | Ask or `/publish-report` |
| **Codex** | `~/.agents/skills/`, `~/.codex/skills/`, `.codex/skills/` | Ask or `$publish-report` |
| **Anything else** | Any Agent Skills folder, or MCP | See [Use Through MCP](#use-through-mcp) |

The skill offers once when the agent finishes a shareable HTML/Markdown file,
and publishes immediately on an explicit "Publish this as a Pagecast". Claude
Code's plugin adds the report-detection hook:

```sh
/plugin marketplace add Amal-David/pagecast
/plugin install pagecast@pagecast
```

More in [plugin/README.md](plugin/README.md).

## Publish From The Terminal

```sh
# HTML or Markdown → /p/<slug>/ link (Pages is the default)
npx pagecast publish "/absolute/path/report.html" --json
npx pagecast publish "/absolute/path/report.md" --expires 7d --json
npx pagecast publish "/absolute/path/report.html" --new-link --json
npx pagecast publish "/absolute/path/report.html" --update <url-or-token> --json

# Built static project, or a connected Worker
npm run build && npx pagecast publish ./dist/index.html --json
npx pagecast publish ./dist/index.html --backend workers --json

# Whole-folder Pages deploy (separate from managed /p/... links)
npx pagecast pages deploy ./dist --project my-static-site --json
```

- Pages `publish` copies every non-hidden, non-symlink file under the source
  folder, up to **512 MiB / 10,000 files**; development roots are rejected.
  Worker folder publishes allow **25 files, 16 MiB each, 256 MiB total**.
- New links are **unlisted** (memorable label + 128-bit suffix). Anyone with
  the URL can open them; unlisted is not private. Password protection is the
  access-control option.
- Repeating a publish in the same agent context updates the same URL; override
  with `--new-link` or `--update`.
- Published reports send `X-Robots-Tag: noindex, nofollow` (Pages) or
  `noindex, nofollow, noarchive` (Worker). This is advisory, not access control.
- `401` → run `npx pagecast pages setup`; `409` → multiple Cloudflare accounts,
  pass `--account <id>`.

## Custom Domain (Pages)

```sh
npx pagecast pages domain add docs.example.com --json
npx pagecast pages domain status --json   # DNS + certificate progress
npx pagecast pages domain remove --json
```

Add it from **Settings → Custom domain** too. Links keep using the pages.dev
host until Cloudflare reports the domain `active`, then re-host in place under
the same `/p/<slug>/` paths. One domain per project; a subdomain needs a CNAME
(any DNS), an apex domain must be a zone on the same Cloudflare account. The
pages.dev host keeps working, and a custom domain is not access control.

## Pagecast Worker (beta)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Amal-David/pagecast/tree/main/worker)

The standalone [`worker/`](worker/README.md) package deploys a Worker with
static assets, D1, R2, a Durable Object, Queue, and Cron. It adds immutable
versions and rollback, public/unlisted/password/allowlist access, one-time
grants, collaboration (members, comments, reviews, approvals, presence),
analytics, audit, signed webhooks, jobs, and authenticated remote MCP at `/mcp`.

```sh
cd worker && npm ci && npm run check && npm run deploy:dry-run && npm run deploy

npx pagecast workers connect --origin https://YOUR-WORKER.example \
  --owner YOUR_OWNER --token 'pcv2_...' --json
npx pagecast workers status --json
npx pagecast workers migrate <pages-publication-token> --json
npx pagecast workers versions <publication-token> --json
npx pagecast workers rollback <publication-token> <version-id> --json
```

Generate five independent 32-byte secrets (`ADMIN_TOKEN`, `TOKEN_HASH_KEY`,
`ANALYTICS_HMAC_KEY`, `COOKIE_SIGNING_KEY`, `WEBHOOK_SIGNING_KEY`). Password and
grant delivery require an isolated `CONTENT_ORIGIN` and fail closed without it.
See [worker/README.md](worker/README.md) for secrets, custom domains, Access
identity, backups, retention, and recovery.

## Use Through MCP

Local stdio server:

```json
{
  "mcpServers": {
    "pagecast": {
      "command": "npx",
      "args": ["pagecast", "mcp"]
    }
  }
}
```

Tools: `status`, `list_pages`, `publish_content`, `publish_file`,
`revoke_publication`, `custom_domain`. `publish_file` isolates the entry file;
sibling assets need `includeAssets: true` and `confirmAssets: true`. Revoke
needs `confirm: true`. The admin API stays loopback-only. The Worker exposes a
separate remote MCP endpoint with expiring scoped tokens — see
[worker/README.md](worker/README.md).

## Screenshots

<p align="center">
  <img src="media/screenshots/activity.png" alt="Pagecast Activity view: views, anonymous uniques, recent access events" width="900">
</p>
<p align="center">
  <img src="media/screenshots/custom-domain.png" alt="Pagecast Settings: active custom domain" width="900">
</p>
<p align="center">
  <img src="media/screenshots/worker-settings.png" alt="Pagecast Settings: connected, verified Pagecast Worker" width="760">
</p>

## Cloudflare Limits (December 2026)

| Limit | Pages (Free) | Workers static assets (Free) |
| --- | --- | --- |
| Static asset requests | Free and unlimited | Free and unlimited |
| Files per site / Worker version | 20,000 | 20,000 (100,000 paid) |
| Largest single file | 25 MiB | 25 MiB |
| Sites / Workers per account | 100 Pages projects | 100 Workers (500 paid) |
| Code requests | Pages Functions share Workers quota | 100,000/day, 10 ms CPU |
| Custom domain | 100 per project; external DNS via CNAME for subdomains | Domain must be a zone on the same Cloudflare account |
| Paid upgrade | Cloudflare Pro: 5,000 builds/month, 100,000 files | Workers Paid $5/mo: 10M requests, 30M CPU ms, 100,000 files |

| Worker resource | Free allowance | Used for |
| --- | --- | --- |
| D1 | 5M rows read/day, 100k written/day, 5 GB, 10 databases | Metadata, versions, access, collaboration, audit, jobs |
| R2 | 10 GB-month, 1M Class A, 10M Class B, free egress | Immutable publication files and manifests |
| Queues | 10,000 queues, 10,000 ops/day, 24h retention | Webhooks, cleanup, expiry, repair, inspection |

Cloudflare now recommends Workers static assets for new static projects while
continuing to support Pages. Pagecast defaults to Pages because existing links,
deploy history, and password gates already live there; the Worker is opt-in.
Check Cloudflare's docs before relying on a figure — limits and prices change.

## Activity, Passwords, Deploy History

**Activity** (optional, Settings): deploys a Worker + D1 in your account and
shows views, anonymous uniques, and recent access events. Coarse geo, device
class, referrer host; raw IPs are HMACed and discarded; events expire after 30
days. Audit visibility, not access control.

**Password protection**: toggle in the app, or:

```sh
npx pagecast publish "/absolute/path/report.html" --password "your-password" --json
npx pagecast publish "/absolute/path/report.html" --no-password --json
```

**Deploy history**: every Pages publish creates an immutable deployment:

```sh
npx pagecast pages deployments list --json
npx pagecast pages deployments delete <id> --json     # live deployment protected
npx pagecast pages deployments prune --keep 5 --yes --json
```

Old snapshot URLs keep working until pruned. Local staging cleanup is recovered
under the workspace lease; imported workspaces drop pre-Home staging trees and
prune missing markers from the Home registry. See [PASSWORD-PROTECTION.md](PASSWORD-PROTECTION.md)
and [SECURITY.md](SECURITY.md).

## Docker, Extension, WebMCP

```sh
docker compose up --build
# or:
docker run --rm -p 127.0.0.1:4173:4173 -p 127.0.0.1:4174:4174 \
  -v "$PWD/.pagecast:/app/.pagecast" ghcr.io/amal-david/pagecast:latest serve
```

Map ports to loopback only. Containers use `CLOUDFLARE_API_TOKEN` +
`CLOUDFLARE_ACCOUNT_ID` instead of OAuth. The Docker image covers the local app
and Pages workflow; the Worker deploys separately.

**Chrome extension (experimental):** load `extension/` unpacked, or the
`pagecast-extension-v<version>.zip` from the [matching release](https://github.com/Amal-David/pagecast/releases),
then enable file URL access — see [extension/README.md](extension/README.md).
**WebMCP:** opt-in browser-native publishing requires source review and
confirmation — see [WEBMCP.md](WEBMCP.md).

## Security

- Admin UI binds to loopback, rejects non-loopback Host headers, and requires
  same-origin browser mutations plus CSRF/capability checks.
- Report HTML is served from the separate preview origin (port 4174) in a
  sandboxed iframe.
- Older immutable deployment URLs keep their snapshot until pruned. Custom
  domains change the hostname, not access; pages.dev still serves the same pages.
- CLI path publishing exposes every file under the source folder — keep secrets
  out.
- Worker credentials live in a separate private file; responses redact secrets,
  hashes, digests, R2 keys, and visitor IDs. Password/grant delivery needs
  `CONTENT_ORIGIN`. Webhooks reject private/loopback destinations.

Full model: [SECURITY.md](SECURITY.md).

## Telemetry

Anonymous usage stats only — command, Pagecast/Node version, OS/arch. Fresh
interactive installs are opt-out; CI is off. Fields: [PRIVACY.md](PRIVACY.md).

```sh
npx pagecast telemetry status|disable|enable
# env: PAGECAST_TELEMETRY=0|1, DO_NOT_TRACK=1 (always wins)
```

## Development

```sh
npm run build:native       # bundled staging cleanup helpers (Go 1.25+)
npm start                  # run from source
npm run check && npm test  # verification
npm run build              # helpers + React admin UI (pnpm 10)
```

Worker checks: `cd worker && npm ci --ignore-scripts && npm run check && npm run db:migrate:local && npm run deploy:dry-run`.

The root package has two pure JS/WASM runtime dependencies (`satori`,
`@resvg/resvg-wasm`) for local OG cards. Layout: `src/`, `public/`, `web/`,
`worker/`, `plugin/`, `.codex/skills/`, `test/`.

## Contributing

Issues and PRs welcome. Branch from `main`, avoid unnecessary runtime
dependencies, run `npm run check && npm test` (plus worker checks for Worker
changes), and rebuild `public/` if you touched `web/`. Report security issues
privately via [SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
