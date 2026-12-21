# Pagecast

**The open publish button for coding agents.** Preview HTML, Markdown, and
static mini apps locally, then publish them to a link you own — from Pi,
OpenCode, Command Code, Amp, Claude Code, Codex, or any harness that speaks
Agent Skills or MCP.

Pages deploy to **your Cloudflare account** through Cloudflare Pages (the
default) or an optional self-hosted **Pagecast Worker** with versioned delivery,
access lists, review, and remote MCP. Free and open source, MIT licensed.

**Site:** <https://pagecasthq.pages.dev/> ·
**Agent skill:** [`publish-report` on Skills.sh](https://www.skills.sh/amal-david/pagecast/publish-report) ·
**Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)

<p align="center">
  <img src="media/screenshots/workbench.png" alt="Pagecast workbench: page list, live preview, password-protected Launch Readiness Review report, and a link on a custom domain" width="960">
</p>

Most agent output dies as a file path. Pagecast gives it an address.

Claude Artifacts and Codex Sites showed how well a publish button fits inside a
chat — and what it cannot do. Both live inside one vendor's product, on that
vendor's domain, on that vendor's terms. If you run Pi, OpenCode, Command Code,
or Amp, you have the same agent and none of the canvas: the report sits in
`~/…/report.html`, one `file://` away from being useful to anyone else.

Pagecast closes that gap without asking you to change harnesses or hand your
pages to another host. One local app, one portable skill file (or a stdio MCP
server), and any agent that can run a shell command can publish an HTML report,
a Markdown doc, or a built static mini app to infrastructure that belongs to
you. No Pagecast account, no hosted content store, no lock-in.

## What it replaces

| | Claude Artifacts | Codex / ChatGPT Sites | Pagecast |
| --- | --- | --- | --- |
| **Works from** | Claude | Codex and ChatGPT | Pi, OpenCode, Command Code, Amp, Claude Code, Codex — or anything with Agent Skills or MCP |
| **Page lives on** | claude.ai | OpenAI-managed hosting | Your Cloudflare Pages project, or your own Pagecast Worker on Cloudflare |
| **Cost** | Tied to a Claude plan | Paid ChatGPT plans; hosting terms are OpenAI's to set | Free and open source; fits Cloudflare's free tiers |
| **Your own domain** | No | Vendor-managed | Yes — a Pages custom domain (built in) or a Worker custom domain |
| **Access control** | Vendor sharing options; many viewers need a sign-in | Workspace, invited viewers, or public sharing per admin settings | Unlisted link by default; edge password and expiry on Pages; password, allowlist, and grant links on a Worker |
| **Versions and rollback** | Unpublish from the chat | Managed in ChatGPT | Pages deploy history, or immutable Worker versions with activation and rollback |
| **Collaboration** | Inside Claude | Workspace sharing | Optional Worker organizations, members, comments, reviews, approvals, presence |
| **Open source** | No | No | MIT |

Vendor details reflect publicly documented behavior as of December 2026 and can
change — check their docs. Pagecast is not affiliated with, or endorsed by,
Anthropic, OpenAI, or Cloudflare.

## Two backends, one workflow

Cloudflare Pages is the default and stays deliberately small: publish, get a
link, re-sync it in place. The optional Pagecast Worker is for when a link needs
to behave like a document with a life of its own. Existing Pages links never
move automatically; choosing Worker delivery adds a second publication beside
the Pages one and leaves the Pages URL live for recovery.

| | Cloudflare Pages (default) | Pagecast Worker (beta, opt-in) |
| --- | --- | --- |
| **Setup** | One-click Wrangler OAuth in the app | Deploy `worker/` to your Cloudflare account, connect a scoped token in Settings |
| **Storage** | Whole-site Pages deployments | Immutable files in R2 with D1 metadata |
| **History** | Pages deployment snapshots; prune old ones | Per-publication immutable versions, activation, rollback |
| **Access** | Unlisted links, edge password, expiry, revoke | Public, unlisted, password, allowlist, one-time grants, expiry |
| **Collaboration** | Local operator workflow | Organizations, members, comments, review decisions, approval gates, presence |
| **Operations** | Optional Activity Worker for views and uniques | Cookieless analytics, redacted audit, signed webhooks, Queue/Cron jobs, optional link/index checks |
| **Agents** | Local stdio MCP (5 tools) | Local stdio MCP plus authenticated remote HTTP MCP at `/mcp` (56 tools) |
| **Custom domain** | `pagecast pages domain add <host>` — moves links once Cloudflare marks it active | Operator-configured Worker custom domain; `CONTENT_ORIGIN` required for password/grant delivery |
| **Best for** | Sharing a report or doc in seconds | Versioned, reviewed, access-controlled distribution |

Worker publishing is a beta: the local dashboard stays local, and the hosted
Worker admin asset is a placeholder. Live Worker provisioning, Deploy to
Cloudflare after merge, Cloudflare Access wiring, and custom domains remain
operator actions. The full operator procedure, secrets, storage model, backups,
and limits are in [worker/README.md](worker/README.md).

## What you get

- **A real URL on infrastructure you own.** Pages publishes create immutable
  Cloudflare deployments in your account; Worker publishes stream immutable
  files from R2 through your own Worker.
- **HTML, Markdown, and static mini apps.** Hand it a polished HTML report, a
  plain `.md` file, or the `dist`/`build`/`out` folder from a small web project.
- **Unlisted by default.** New links pair a memorable label with a 128-bit
  suffix. Renaming to a short public slug or sharing a password-gated link are
  deliberate choices; unlisted is not private.
- **A local workbench.** Live desktop/mobile preview, publish and re-sync in
  place, rename with redirects, edit in-app, auto-sync source files, password
  protection, expiry, deploy history, and revoke.
- **Your own domain.** Attach a Pages custom domain from Settings or the CLI;
  Pagecast waits for DNS and certificate checks before switching links, and
  re-hosts existing `/p/<slug>/` paths in place.
- **Quiet analytics.** Optional cookieless Activity shows views, anonymous
  uniques, and coarse geo/device/referrer for the last 30 days. Raw IPs are
  never stored.
- **Every way to ask.** Use the dashboard, headless `pagecast` commands with
  `--json`, the `publish-report` agent skill, the stdio MCP server, the Chrome
  extension, or opt-in browser WebMCP.

<p align="center">
  <img src="media/screenshots/activity.png" alt="Pagecast Activity view with views, anonymous uniques, and recent access events" width="900">
</p>
<p align="center">
  <img src="media/screenshots/deploy-history.png" alt="Pagecast Settings: deploy history with snapshot list and cleanup controls" width="700">
</p>
<p align="center">
  <img src="media/screenshots/custom-domain.png" alt="Pagecast Settings: an active custom domain serving published links" width="900">
</p>
<p align="center">
  <img src="media/screenshots/worker-settings.png" alt="Pagecast Settings: a connected, verified Pagecast Worker with D1, R2, Durable Object, Queue and static assets ready" width="800">
</p>

## Quick Start

Requires Node.js 20.19+ and a Cloudflare account (for publishing). No global install:

```sh
npx pagecast
```

This starts the local app and opens the admin UI:

- Admin UI — `http://pagecast.localhost:4173`
- Local preview/public origin — `http://pagecast.localhost:4174`
- Pagecast Home — `~/.pagecast/home/` (Cloudflare target, publication registry, settings)
- Workspace metadata — `.pagecast/` in the current directory

One OS user profile owns one Pagecast Home and Cloudflare subdomain. Run the CLI
from the relevant project; use `--data-dir` only for an intentionally isolated
CI/container profile. If the default ports are busy, Pagecast falls forward to
the next free pair and remembers it.

In the admin UI, confirm the suggested Home subdomain and click **Connect
Cloudflare** — Pagecast runs Wrangler's scoped browser OAuth flow (Cloudflare
labels the app **Wrangler**) and resumes setup after consent. From a source
checkout, run `npm start` instead. Prefer containers? See
[Run with Docker](#run-with-docker).

Run in the background, or (macOS) install a login service plus a local-only
`http://pagecast.localhost` redirect:

```sh
npx pagecast background start && npx pagecast open
npx pagecast setup-local-url
# manage: pagecast local-url status|remove, pagecast background service status|uninstall
```

Headless/advanced setup:

```sh
npx pagecast pages setup --project your-pagecast-home
# multiple accounts? add  --account <account-id>
# automation? export CLOUDFLARE_API_TOKEN (scoped Pages:Edit) + CLOUDFLARE_ACCOUNT_ID
```

**Upgrading from 0.7:** restart running Pagecast processes after updating
(`npx pagecast@0.8.0 background stop` then start again, or reinstall the macOS
login service with `npx pagecast@0.8.0 background service install`). Saved
publications, Pages URLs, and legacy links are retained. Worker delivery is
opt-in and external: deploy `worker/` first, then connect it in
**Settings → Pagecast Worker**.

**Upgrading from 0.5:** stop the old process (`npx pagecast@0.5.0 background stop`),
reinstall the macOS login service if you use it, and reload the unpacked Chrome
extension from the matching release. The first 0.6 launch creates
`~/.pagecast/home/` and imports compatible workspace publications without
changing URLs; publications on other Cloudflare projects remain legacy targets
until you explicitly attach or move them.

## Use From Your Harness

Pagecast ships a portable Agent Skills file and a local stdio MCP server. Pick
whichever fits your harness; both run the same local CLI and write to the same
Pagecast Home.

**Install the skill for every detected agent** (Skills CLI):

```sh
npx skills add https://github.com/amal-david/pagecast --skill publish-report -g
```

Or name the harnesses explicitly:

```sh
npx skills add https://github.com/amal-david/pagecast --skill publish-report -g \
  -a pi -a opencode -a command-code -a amp -a codex -a claude-code
```

**Or drop the skill into the shared Agent Skills folder** that Pi, OpenCode,
Amp, Command Code, and other harnesses already read:

```sh
git clone --depth 1 https://github.com/Amal-David/pagecast.git /tmp/pagecast
mkdir -p ~/.agents/skills
cp -R /tmp/pagecast/.codex/skills/publish-report ~/.agents/skills/
```

| Harness | Where it looks | How to invoke |
| --- | --- | --- |
| **Pi** | `~/.agents/skills/`, `~/.pi/agent/skills/`, `.agents/skills/`, `.pi/skills/` | Ask, or `/skill:publish-report` |
| **OpenCode** | `~/.agents/skills/`, `~/.config/opencode/skills/`, `.opencode/skills/` | Ask, or mention the skill by name |
| **Command Code** | `~/.agents/skills/`, `~/.commandcode/skills/`, `.commandcode/skills/` | Ask, or `/publish-report` |
| **Amp** | `~/.agents/skills/`, `~/.config/agents/skills/`, `.agents/skills/` | Ask; or `amp skill add <path-to-skill> --global` |
| **Claude Code** | `~/.claude/skills/`, `.claude/skills/`, or the plugin below | Ask, or `/publish-report` |
| **Codex** | `~/.agents/skills/`, `~/.codex/skills/`, `.codex/skills/` | Ask, or `$publish-report` |
| **Anything else** | Any Agent Skills folder, or MCP | See [Use Through MCP](#use-through-mcp) |

The skill teaches the agent to offer once when it finishes a shareable
HTML/Markdown file, and to publish immediately on an explicit "Publish this as a
Pagecast" instruction. An explicit request is treated as consent; a proactive
suggestion still asks first. It also covers `--expires`, `--label`, `--new-link`,
`--update`, and the live goal-progress page.

Claude Code's plugin adds the report-detection hook on top of the skill:

```sh
/plugin marketplace add Amal-David/pagecast
/plugin install pagecast@pagecast
```

Codex-native copy, if you prefer `~/.codex/skills/`:

```sh
cp -R .codex/skills/publish-report ~/.codex/skills/    # from a clone
```

More detail in [plugin/README.md](plugin/README.md).

## Publish From The Terminal

```sh
# An HTML or Markdown file → a memorable /p/<slug>/ link (Pages is the default)
npx pagecast publish "/absolute/path/report.html" --json

# Set an expiry — 7d, 12h, or never (default 30d)
npx pagecast publish "/absolute/path/report.html" --expires 7d --json

# Force a new URL, or explicitly update a known one
npx pagecast publish "/absolute/path/report.html" --new-link --json
npx pagecast publish "/absolute/path/report.html" --update <url-or-token> --json

# A built static project → publish its entry file
npm run build && npx pagecast publish ./dist/index.html --json

# Publish through a connected Worker instead of the default Pages backend
npx pagecast publish ./dist/index.html --backend workers --json

# Inspect versions, roll back, or add Worker delivery beside an existing Pages link
npx pagecast workers versions <publication-token> --json
npx pagecast workers rollback <publication-token> <version-id> --json
npx pagecast workers migrate <pages-publication-token> --json

# A whole folder → replace a named Pages project directly (--branch defaults to main)
npx pagecast pages deploy ./dist --project my-static-site --json
```

Things to know:

- The default Pages `publish` copies every non-hidden, non-symlink file under
  the source folder, referenced or not — publish from a clean folder and keep
  secrets elsewhere. New source copies are limited to **512 MiB and 10,000
  files**, including files that grow while copying. Development roots (such as
  folders containing a package/build manifest, dependencies, Git repositories,
  or worktrees) are rejected before copying. Publish the finished
  `dist`/`build`/`out` folder or put a standalone report and its assets in a
  dedicated folder. Worker file publishing isolates the selected file.
- New links are **unlisted**: a memorable label plus a 128-bit suffix. Anyone
  with the URL can view it — unlisted is not private. The admin UI's **Short
  public link** toggle (or renaming to a vanity slug) makes a guessable public
  drop instead. Password protection is the access-control option.
- Publishing is context-aware: repeating a publish for the same item in the same
  agent context updates the existing URL. Context comes from `--context-id`,
  `PAGECAST_CONTEXT_ID`, `CODEX_THREAD_ID`, `CLAUDE_SESSION_ID`, then a
  workspace/source fallback; override matching with `--new-link` or `--update`.
- `pages deploy` is a separate, stateless whole-site operation on the named
  project. It never changes the project used for managed `/p/...` links —
  use a separate project unless replacing the managed site is intentional.
- `statusCode 401` → authentication required (interactive runs start Wrangler
  auth automatically); `statusCode 409` → conflict, follow the returned message.
- A Worker file publish stages only the selected file and normalizes its entry
  to `index.html`. A Worker folder publish includes its selected public tree,
  with a maximum of **25 files, 16 MiB per file, and 256 MiB total**. Upload
  sessions expire after 24 hours; access policy is applied before a completed
  version becomes active.
- Published reports send `X-Robots-Tag: noindex, nofollow` on static files and
  Function responses; Worker publications use `noindex, nofollow, noarchive`.
  These headers ask search engines to exclude reports; they are not access
  control. Re-publish Pages sites to apply them, and deploy the updated Worker
  to apply them to existing Worker publications.

## Custom Domain (Pages)

Published links use the Cloudflare-assigned `<project>.pages.dev` host by
default. Point your own hostname at them from the admin UI
(**Settings → Custom domain**) or the terminal:

```sh
npx pagecast pages domain add docs.example.com --json
npx pagecast pages domain status --json               # DNS + certificate progress
npx pagecast pages domain remove --json
```

Adding a domain does not make it live. Cloudflare validates DNS and issues a
certificate first, and your links keep using the pages.dev host until it
reports `active`. `status` prints the record you still need to create, plus
which check is outstanding (`DNS validation` or `Certificate`).

- **One domain per Pages project.** Adding a second is refused rather than
  swapped in silently. A domain already attached in Cloudflare's dashboard is
  adopted by name instead of being re-created.
- **Subdomain** (`docs.example.com`) — DNS can live anywhere; create a `CNAME`
  from the subdomain to `<project>.pages.dev`.
- **Apex domain** (`example.com`) — Cloudflare only serves a Pages apex domain
  when the domain is a zone on the *same* Cloudflare account, with nameservers
  pointed at Cloudflare.
- The pages.dev host keeps working, and existing links are re-hosted in place —
  the `/p/<slug>/` path never changes. Pages published before the switch still
  carry the old host in their generated `og:` metadata until re-published; the
  command tells you how many.
- A custom domain is not access control: the same pages stay reachable on the
  pages.dev host. Password protection covers every hostname the project answers
  on.

Worker custom domains are separate and operator-configured: add the domain in
Cloudflare Dashboard → Workers & Pages → Pagecast → Settings → Domains &
Routes, then set `PUBLIC_ORIGIN` (and `CONTENT_ORIGIN` for password or grant
delivery). See [worker/README.md](worker/README.md).

## Pagecast Worker (beta)

The optional Worker backend runs on Cloudflare Workers with static assets, D1,
R2, a Durable Object, Queue, and Cron. It is deployed separately from the local
app and is never enabled implicitly.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Amal-David/pagecast/tree/main/worker)

**Deploy and connect:**

```sh
# from the repository (or use the Deploy to Cloudflare button above)
cd worker
npm ci
npm run check
npm run deploy:dry-run
npm run deploy          # applies D1 migrations, then wrangler deploy
```

1. Generate five independent 32-byte secrets (`ADMIN_TOKEN`, `TOKEN_HASH_KEY`,
   `ANALYTICS_HMAC_KEY`, `COOKIE_SIGNING_KEY`, `WEBHOOK_SIGNING_KEY`) and set
   them as Worker secrets. Never reuse one value.
2. Create a scoped owner token with the bootstrap secret, then connect:
   ```sh
   npx pagecast workers connect --origin https://YOUR-WORKER.example \
     --owner YOUR_OWNER --token 'pcv2_...' --json
   npx pagecast workers status --json
   ```
3. In the dashboard choose Worker delivery for a new link, or migrate a Pages
   publication with `npx pagecast workers migrate <token> --json`. Migration adds
   a Worker publication to the same report and leaves the Pages URL live.

**What the Worker adds:**

- **Immutable versions** in R2 with canonical manifests, D1 metadata, resumable
  uploads, activation, rollback, rename, revoke, restore, and expiry.
- **Access modes:** public, unlisted, password, allowlist, and one-time grants.
  Password and grant delivery require `CONTENT_ORIGIN` (an isolated wildcard
  content origin) or they fail closed with 503.
- **Collaboration:** organizations, actors, memberships, invitations, comments,
  review decisions, approval gates, and live presence.
- **Operations:** privacy-preserving analytics, redacted audit reads, signed
  webhooks with retries and dead letters, Queue/Cron jobs, and link/index
  inspection. Screenshot, PDF, and accessibility jobs need the optional paid
  `BROWSER` binding and fail visibly without it.
- **Remote MCP:** stateless Streamable HTTP MCP at `/mcp` with expiring scoped
  tokens, strict Host/Origin checks, 56 explicit tools, and `confirm: true` on
  destructive tools. MCP never reads local files or triggers local builds.

The Worker keeps raw IPs out of storage (transient addresses are HMACed for
analytics), stores credentials in a separate `0600` file locally, and redacts
bootstrap secrets, bearer credentials, password hashes, token digests, and R2
object keys from dashboard responses. See [worker/README.md](worker/README.md)
for secrets, custom domains, Cloudflare Access identity, remote MCP config,
backups, retention, and recovery.

## Activity Analytics

Optional, enabled in Settings: Pagecast deploys a Worker + D1 database to your
Cloudflare account and shows views, anonymous uniques, and recent events beside
each link, plus a global **Activity** view. Events carry coarse geo, device
class, and referrer hostname; raw IPs are HMACed with a per-Home secret and
discarded, and detailed events expire after 30 days. Analytics is audit
visibility, not access control — use password protection to restrict access.

## Password Protection

Gate any published page from the admin UI (**Password protection** toggle) or headlessly:

```sh
npx pagecast publish "/absolute/path/report.html" --password "your-password" --json
npx pagecast publish "/absolute/path/report.html" --no-password --json   # remove it
```

Enforced at the edge by a generated Cloudflare Pages Function covering every
file of a multi-file report. Older immutable deployments keep the gate state
they shipped with — prune deploy history if an unprotected snapshot must stop
being reachable. Crypto and security model:
[PASSWORD-PROTECTION.md](PASSWORD-PROTECTION.md). The Worker backend has its own
password, allowlist, and grant policies described above.

## Deploy History

Every Pages publish or re-sync creates an immutable whole-site Cloudflare
deployment with its own `<hash>.pages.dev` URL. Manage them from the admin UI
(**Settings → Deploy history**) or the terminal:

```sh
npx pagecast pages deployments list --json
npx pagecast pages deployments delete <id> --json     # the live deployment is protected
npx pagecast pages deployments prune --keep 5 --yes --json
```

Removing a snapshot never affects your live site or pages. But expiry, password
changes, and revoke apply only to the replacement deployment — prune history
when old snapshot URLs must stop working.

Local temporary deployment directories are separate from this cloud history.
While holding its workspace lease, Pagecast recovers abandoned staging at
startup and before preparing another publication. It retains active owners and
fresh interrupted operations for a 24-hour grace period. The staging tree
stays in place while any operation is active, fresh, or unrecognized. Once the
tree can be retired, recovery claims it before deleting old operations. The
bundled cleanup helper removes entries relative to an opened staging directory
and verifies its identity, so a replaced directory cannot redirect removal into
saved publications or deployed copies. An interrupted claim is recovered on the
next run. Cleanup failures are reported, recorded for retry, and block
additional staging until removal succeeds. If recovery fails at startup,
Pagecast warns and keeps the admin UI and read-only views available; legacy
staging migration waits for successful recovery on a later startup. Saved
publication snapshots and last-deployed copies are retained; failed source
copies or direct-site deployments keep the last committed copy. Imported
workspaces drop pre-Home staging trees (`pages-site`, `pages-deploy`,
`feedback-deploy`) once they are safe to remove, and the Home registry prunes
entries whose workspace marker is missing or mismatched.

## Cloudflare limits and costs (December 2026)

Both Cloudflare Pages and Workers serve static files with free, unlimited
requests. The limits that matter are files, file size, code execution, and the
storage products the Worker backend uses. Figures below are from Cloudflare's
public docs in December 2026 — check the linked pages before relying on a
number, because Cloudflare changes limits and pricing.

| Limit | Pages (Free) | Workers static assets (Free) |
| --- | --- | --- |
| Static asset requests | Free and unlimited | Free and unlimited |
| Files per site / Worker version | 20,000 | 20,000 (100,000 on Workers Paid) |
| Largest single file | 25 MiB | 25 MiB |
| Sites / Workers per account | 100 Pages projects | 100 Workers (500 paid) |
| Request quota that runs code | Pages Functions share Workers Free quota | 100,000 requests/day, 10 ms CPU |
| Builds (Git-connected) | 500/month, 1 concurrent, 20-minute timeout | Workers Builds: 3,000 minutes/month, 1 concurrent |
| Custom domain | 100 per project; subdomain CNAME works with external DNS, apex needs a Cloudflare zone | Requires an active zone in the same Cloudflare account |
| Paid plan | Cloudflare Pro: 5,000 builds/month, 100,000 files | Workers Paid: $5/month minimum; 10M requests and 30M CPU ms included |

**Worker backend resources (Workers Free allowances):**

| Product | Free allowance | What it means for Pagecast Worker |
| --- | --- | --- |
| Workers | 100,000 requests/day, 10 ms CPU; 100 Workers | Hosts the Worker runtime and public delivery; static asset requests are free and unlimited |
| D1 | 5M rows read/day, 100k rows written/day, 5 GB storage, 10 databases | Publication metadata, versions, access policies, collaboration, audit, jobs. Over-limit queries fail until midnight UTC |
| R2 | 10 GB-month storage, 1M Class A ops/month, 10M Class B ops/month, free egress | Immutable publication files and manifests. Standard storage becomes $0.0185/GB-month on Jan 1, 2027 (new) or Mar 15, 2027 (existing) |
| Queues | 10,000 queues, 10,000 operations/day, 24-hour retention | Webhook delivery, cleanup, expiry, repair, inspection, and rendering jobs |
| Durable Objects | Included with SQLite-backed Durable Objects | Serializes owner mutation coordination |

Pagecast's Pages `publish` uploads directly through Wrangler and does not use
Cloudflare's Git build allowance; the 500 builds/month limit applies when you
connect Git. Cloudflare now tells new static projects to start with Workers
static assets, while continuing to support Pages. Pagecast defaults to Pages
because existing links, deploy history, and password gates already live there;
the Worker backend is the opt-in path when you want Cloudflare's newer runtime,
versioning, and access controls.

## Use Through MCP

Pagecast can run as a local Model Context Protocol server, so MCP-capable agents
can publish, inspect, and revoke through a bounded tool surface. Configure the
stdio server:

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

It shares the same user-level Home, Cloudflare credentials, expiry, and
password behavior as `npx pagecast publish`; add `"--data-dir"` only for an
intentionally isolated MCP profile.

| Tool | Purpose | Safety notes |
| --- | --- | --- |
| `status` | Show Cloudflare/Pagecast connection state. | Redacted by default; `verbose: true` only for trusted local clients. |
| `list_pages` | List known reports and published links. | Redacted by default; `verbose: true` reveals local paths/build settings. |
| `publish_content` | Publish supplied HTML or Markdown content. | Supports `mode: upsert\|new\|update`, `contextId`, `publication`; deterministic upserts need `itemKey`. |
| `publish_file` | Publish a local `.html`/`.htm`/`.md`/`.markdown` file. | Isolates the entry file; sibling assets require `includeAssets: true` **and** `confirmAssets: true`. |
| `revoke_publication` | Take a published token offline and redeploy. | Requires `confirm: true` because it changes a live URL. |
| `custom_domain` | Inspect, add, or remove a Pages custom domain. | Links switch only once Cloudflare reports the domain active. |

The Worker exposes a separate authenticated remote MCP endpoint at `/mcp` with
56 explicit tools and expiring scoped tokens; see
[worker/README.md](worker/README.md).

The local MCP server is separate from the admin API, which stays loopback-only —
do not expose the admin port to a VPN or shared network. This release supports
local stdio MCP for the default workflow; the Worker's remote MCP is an
operator-configured HTTPS endpoint on your own Worker.

## Run with Docker

A single image bundles the whole `pagecast` CLI — it serves the admin dashboard
and runs every publish/deploy command.

```sh
# Serve the dashboard (then open http://localhost:4173)
docker compose up --build

# Or run the released image from GHCR
docker pull ghcr.io/amal-david/pagecast:latest
docker run --rm \
  -p 127.0.0.1:4173:4173 -p 127.0.0.1:4174:4174 \
  -v "$PWD/.pagecast:/app/.pagecast" \
  ghcr.io/amal-david/pagecast:latest serve
```

Publishing from a container uses an API token, not the dashboard's OAuth
button. Copy `.env.example` to `.env` with `CLOUDFLARE_API_TOKEN`
(+ `CLOUDFLARE_ACCOUNT_ID`), or run headlessly:

```sh
docker run --rm -v "$PWD:/work" -w /work \
  -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID \
  ghcr.io/amal-david/pagecast:latest publish ./report.html --json
```

Notes:

- The admin server can run build and publish commands, and its browser-mutation
  checks are not remote-user authentication. Always map both ports to the
  host's **loopback only** (`-p 127.0.0.1:4173:4173`, never bare `-p` mappings).
- On Linux the container runs as uid 1000 (`node`); `mkdir -p .pagecast` before
  `compose up` (or `chown 1000:1000 .pagecast`) avoids bind-mount permission
  errors.
- Wrangler is pinned (see `src/platform.js`) and baked into the image, so
  deploys don't contact npm at runtime.
- The Docker image covers the local app and Pages workflow. The optional
  Pagecast Worker deploys separately from `worker/`.

## Chrome Extension (Experimental)

> ⚠️ Experimental — load-unpacked only, not yet on the Chrome Web Store.

When an agent opens an HTML file as `file:///…/report.html`, the bundled
extension adds a one-click **Publish to Pagecast** button (the server must be
running). Load `extension/` from a source checkout — or the
`pagecast-extension-v<version>.zip` from the [matching release](https://github.com/Amal-David/pagecast/releases) —
via `chrome://extensions` → **Developer mode** → **Load unpacked**, then enable
**"Allow access to file URLs"**. See [extension/README.md](extension/README.md).

## Browser-native WebMCP publishing

The local dashboard offers an opt-in WebMCP preview on supported Chrome builds.
Agents can check publication capabilities and submit new HTML or Markdown; each
publication requires source review and explicit confirmation before upload.
The workflow reuses Pagecast's existing publisher and does not expose local
files or paths. See [WebMCP setup, permissions and validation](WEBMCP.md).

## Admin UI Features

- Add `.html`/`.md` files by path or `file:///…` URL, deployable static folders,
  or source folders with a build command and output directory.
- Drag to reorder; publish, re-sync in place, rename links (old links redirect;
  vanity slugs are public drops), or revoke one/all versions.
- Auto-sync path-backed reports; password-protect pages; edit HTML in-app without
  touching the original source file.
- Attach a custom domain, view DNS/certificate progress, and re-host links once
  it is live.
- Connect a Pagecast Worker, check its health and bindings, manage versions,
  access, comments, reviews, analytics, audit, webhooks, and jobs for Worker
  publications.
- Review interrupted managed operations and retry safe recovery steps.
- View deploy history and remove old snapshots, with one-click "keep newest N" cleanup.

## Security Model

- Admin UI binds to loopback by default, rejects non-loopback Host headers, and
  requires same-origin browser mutations plus a per-process CSRF token;
  no-Origin mutations require the private workspace capability.
- Draft/report HTML is served only by the separate preview origin (port 4174),
  embedded by the admin origin in a sandbox without top-navigation permission.
- The Chrome extension is limited to its session/status/local-publish routes.
- Production access is through active `/p/<slug>/` links; revoked links 404
  after the replacement deploy. Older immutable deployment URLs retain their
  snapshot until pruned. Both Pages and Worker responses ask search engines not
  to index publications via `X-Robots-Tag`; that is advisory, not access control.
- Custom domains change the hostname, not the access boundary — the pages.dev
  host keeps serving the same pages, and password protection covers every
  hostname. Worker password and grant delivery require an isolated
  `CONTENT_ORIGIN` and fail closed without it.
- Public routes reject directory traversal and hidden files. CLI path publishing
  exposes every regular file under the report's source folder — keep secrets out.
- The Pages root publishes no report listing. Worker publication responses never
  reveal R2 keys, and Worker credentials live in a separate private local file.
- The Pages and Worker roots publish no report index. For recipient identity,
  the Worker can verify a Cloudflare Access JWT only when issuer, audience, and
  JWKS settings are configured and the signature validates; a bearer token is
  still required for control and MCP requests. The local client does not create
  Cloudflare Access service-token headers.
- Worker mutations are serialized per owner by a Durable Object with durable D1
  idempotency receipts. Webhook destinations reject loopback, private, IP
  literal, credentialed, and non-default-port targets.
- See [SECURITY.md](SECURITY.md) for the full model.

## Telemetry

Pagecast can collect **anonymous** usage stats — command name, Pagecast/Node
version, OS/arch — never file contents, paths, URLs, or Cloudflare
tokens/account IDs. Fresh interactive installs are opt-out with a one-time
disclosure; telemetry is automatically off in CI. Exact fields:
[PRIVACY.md](PRIVACY.md).

```sh
npx pagecast telemetry status|disable|enable
# env overrides: PAGECAST_TELEMETRY=0|1, DO_NOT_TRACK=1 (always wins)
```

## Development

```sh
npm run build:native       # build bundled staging cleanup helpers from source
npm start                  # run the packaged app from source
npm run check && npm test  # verification suite
npm run build              # build cleanup helpers and the React admin UI
```

Building or testing from source requires Go 1.25 or later; the build selects
the pinned Go 1.27.2 toolchain. Published npm packages include cleanup binaries
for macOS, Linux, and Windows on x64 and arm64. The Docker image includes its
Linux binary. Neither installation needs Go at runtime.

UI work requires pnpm 10: `pnpm -C web install --frozen-lockfile --ignore-scripts`,
then `pnpm -C web run dev` (proxied to the server on 4173). The root package has
two pure-JS/WASM runtime dependencies for local OG card rendering (`satori` and
`@resvg/resvg-wasm`). Layout: `src/` (CLI, server, publisher),
`public/` (built UI), `web/` (React source), `worker/` (the standalone
Cloudflare Worker backend with its own package, lockfile, migrations, and
tests), `plugin/` + `.codex/skills/` (agent skills), `test/` (Node tests).
Source-folder build commands run through the platform's native shell
(`sh -lc` / `%ComSpec%`) — author portable commands.

Worker checks:

```sh
cd worker
npm ci --ignore-scripts
npm run check
npm run db:migrate:local
npm run deploy:dry-run
```

## Contributing

Issues and pull requests are welcome. Fork and branch from `main`, avoid adding
unnecessary runtime dependencies, run `npm run check && npm test` (plus
`npm --prefix worker run check` for Worker changes) before opening a PR, and
rebuild the admin UI (`npm run build`) if you touched `web/`. Please **don't**
file public issues for security problems — report them privately via
[SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
