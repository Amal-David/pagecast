# Changelog

All notable changes to Pagecast are documented here. This project follows
[semantic versioning](https://semver.org/).

## 0.8.0 — 2026-12-21

### Added

- **Hybrid Pagecast Worker backend (beta)** — Cloudflare Pages remains the
  default, while each publication can opt into a separately deployed Worker
  backed by D1, R2, a Durable Object, Queue, Cron, and static assets.
- **Immutable publication versions** — resumable bounded uploads, canonical R2
  manifests, context-aware upsert, activation, rollback, rename, revoke,
  restore, expiry, and durable idempotency receipts.
- **Worker access and collaboration** — public, unlisted, password, and
  allowlist policies; one-time grants; organizations, actors, memberships,
  invitations, comments, review decisions, approval gates, and live presence.
- **Worker operations** — privacy-preserving analytics, redacted audit reads,
  signed webhooks, delivery retries and dead letters, scheduled repair, link and
  index inspection, and optional screenshot, PDF, and accessibility artifacts.
- **Remote MCP** — authenticated stateless Streamable HTTP MCP at `/mcp`, with
  expiring scoped tokens, strict Host/Origin policy, 56 explicit tools, and
  confirmation on destructive operations.
- **Hybrid dashboard and CLI** — Worker deploy/connect/status, backend labels,
  versions, access, team review, analytics, audit, webhooks, jobs, recovery, and
  Pages-to-Worker migration that preserves the existing Pages URL.
- **Deploy to Cloudflare template** — the standalone `worker/` package includes
  deploy-button metadata, operator documentation, local/remote migration
  commands, secret guidance, and a Wrangler dry-run check.
- **Custom domains** — point your own hostname at published links from
  **Settings → Custom domain**, `pagecast pages domain add|status|remove`, or
  the `custom_domain` MCP tool. Links move to the domain only once Cloudflare
  reports it active, and existing links are re-hosted in place so the
  `/p/<slug>/` path never changes. `status` reports which of Cloudflare's two
  checks a pending domain is waiting on — DNS validation or certificate
  verification — and a domain already attached in Cloudflare's dashboard is
  adopted by name rather than re-created.
- **Browser-native WebMCP publishing** — an opt-in preview in the local
  dashboard lets supported Chrome builds expose publication capabilities and
  accept HTML or Markdown only after source review and explicit per-call
  confirmation. It reuses the existing publisher and exposes no local files or
  paths.
- **Relaunched README and website** — open-harness positioning as the free
  alternative to Claude Artifacts and Codex Sites, setup paths for Pi, OpenCode,
  Command Code, Amp, Claude Code, and Codex, Pages-vs-Worker comparisons,
  Cloudflare limits as of December 2026, and refreshed workbench screenshots.

### Changed

- Pages publications send `X-Robots-Tag: noindex, nofollow` on static files and
  Function responses; Worker publication responses send `noindex, nofollow,
  noarchive`. These headers ask search engines to exclude content; they are not
  access control, and existing sites need re-publishing or redeploying.
- The landing social card and screenshots were rebuilt from the current
  workbench, Activity view, deploy history, custom-domain settings, and Worker
  connection settings.

### Fixed

- **Pagecast Home storage leaks** — tests isolate `HOME`/`USERPROFILE` so they
  no longer register dead temporary workspaces; imported workspaces remove
  pre-Home staging trees (`pages-site`, `pages-deploy`, `feedback-deploy`) once
  they are safe to remove; and the Home registry prunes entries whose workspace
  marker is missing or names a different id.
- **Lease recovery race** — recovery claim cleanup is bounded so a late
  recoverer cannot leak claim files or misreport a replacement lease on
  Windows Node 20.

### Security

- Worker credentials use a separate private file and never enter browser query
  state. Dashboard responses redact bootstrap secrets, bearer credentials,
  password hashes, token digests, R2 object keys, local capabilities, and raw
  visitor identifiers.
- Pages-only report operations exclude Worker publications, so reports that
  keep both backends cannot send Worker rows through legacy Pages deploy paths.
- Webhook destinations reject SSRF-prone targets. Worker mutation coordination,
  upload recovery, Queue leases, and global slug conflicts fail with durable,
  retryable state instead of ambiguous side effects.
- A custom domain changes the serving hostname, not the access boundary; the
  `pages.dev` host keeps serving the same pages, and password protection covers
  every hostname the project answers on.

### Compatibility

- Existing Pages publications and commands keep their behavior and remain the
  default. Migration creates a second Worker publication on the same report; it
  does not revoke, replace, or cut over the Pages URL.
- Live Worker deployment, custom-domain routing, Cloudflare Access policies,
  optional paid Browser bindings, and any Pages cutover remain operator actions.

### Upgrade notes

- Restart running Pagecast processes after updating so they load the current
  bundled staging cleanup helper (source checkouts: `npm run build:native`).
- Saved publications, Pages URLs, legacy links, and deployed copies are
  retained. Worker delivery is opt-in: deploy `worker/` first, then connect it
  in **Settings → Pagecast Worker**.

## 0.7.1 — 2026-10-13

### Fixed

- Publishing rejects development workspaces and enforces source-copy limits,
  including files that grow during copying. HTML and Markdown preparation use
  the validated copy instead of rereading the source.
- Staging cleanup verifies an opened directory's identity and removes entries
  relative to that handle. Directory replacements cannot redirect operation
  cleanup into saved publications or deployed copies.
- Abandoned staging is recovered under the workspace lease. Active and recent
  operations are retained, interrupted cleanup is retried, and cleanup failures
  block additional staging while keeping read-only access available.
- Failed source copies and direct deployments preserve the last committed copy.

### Changed

- npm packages bundle staging cleanup helpers for macOS, Linux, and Windows on
  x64 and arm64. Docker includes its Linux helper; neither needs Go at runtime.
- Package, extension, plugin, and publishing-skill versions are aligned to 0.7.1.

### Upgrade notes

- Restart running Pagecast processes after updating. Source checkouts must run
  `npm run build:native` before starting; building and testing require Go.
- Saved publications, deployed copies, and existing public URLs are retained.

## 0.7.0 — 2026-08-02

### Added

- **Per-page Open Graph card images** — publishing now renders a 1200×630
  social card from each page's own title and description and deploys it with
  the snapshot, so shared links unfurl with the page's content instead of the
  generic Pagecast card. Rendering happens entirely on your machine (satori +
  resvg WASM — the first runtime dependencies, pure JS/WASM, no native
  binaries) and the card ships to your own Pages project; page content never
  touches a third-party service. Pages that declare their own `og:` meta are
  left untouched, publishes without a usable title fall back to the static
  branded card, and white-label publishes remain image-free.

## 0.6.1 — 2026-07-21

### Added

- **Skills.sh installation support** — the packaged publishing skill now has a
  one-command install path and agent-readable catalog guidance.
- **Real Settings navigation and Analytics destination** — Settings sidebar
  items open their actual sections, analytics uses the saved configuration, and
  page actions remain available on one row.

### Fixed

- **Activity credential migration** — compatible legacy feedback credentials
  move into Pagecast Home only when both Pages targets use the same Cloudflare
  account.
- **Wrangler D1 provisioning compatibility** — Activity setup retries without
  `--json` when the installed Wrangler version rejects that option.
- **Telemetry command coverage** — ingestion accepts the current CLI's
  background, local URL, setup, and open command classifications while keeping
  unknown command input anonymized.

## 0.6.0 — 2026-07-14

### Added

- **Pagecast Home** — one user-level Cloudflare subdomain and managed state store
  now owns publications across workspaces; `--data-dir` remains an explicit
  isolated profile and legacy targets remain quarantined until chosen.
- **Agent-context upserts** — CLI and MCP publishing update the same item in the
  same hashed agent context, with `--new-link`, `--update`, and created/updated
  JSON results.
- **Main-canvas Cloudflare onboarding** — resumable Wrangler authorization jobs,
  Home subdomain confirmation, scope explanation, account selection, and retry
  live outside Settings.
- **Privacy-preserving Activity** — D1 access events, anonymous HMAC visitors,
  30-day detailed retention, legacy KV-total migration, per-link summaries, and
  Home-wide Activity. Analytics and reactions are independently enabled.

### Changed

- Explicit “Publish this as a Pagecast” instructions are sufficient consent and
  packaged skills execute them immediately; proactive suggestions still ask.
- Interactive unauthenticated publishes start Wrangler login and resume the
  original operation. Non-interactive runs fail structurally.
- **Anonymous CLI telemetry default** — fresh installs now enable
  the existing allowlisted telemetry by default and show a disclosure. Users can
  opt out with `pagecast telemetry disable`, `PAGECAST_TELEMETRY=0`, or
  `DO_NOT_TRACK=1`; CI remains disabled unless explicitly enabled.

## 0.5.0 — 2026-07-10

### Added

- **Separate preview trust boundary** — report HTML now comes from the local
  public/preview origin, never the admin origin. Admin redirects old
  `/preview/...` requests and embeds previews with a restrictive iframe sandbox.
- **Authenticated local mutations** — browser writes require an allowed Origin
  and current admin-session token; every no-Origin write uses the private
  workspace capability; the Chrome extension is limited to its three adapter
  routes. Non-loopback binds are rejected, with an explicit wildcard exception
  only for the packaged loopback-mapped Docker proxy.
- **Project-scoped publication state** — Cloudflare identity is the account ID
  plus project name. Snapshots, redirects, protection manifests, and deployment
  staging are isolated by that identity and carry a Pagecast ownership marker.
- **Single-writer recovery** — a workspace lease, private runtime descriptor,
  atomic local state writes, and durable cross-system operation journal prevent
  concurrent CLI/MCP/server mutations from silently losing updates and keep
  incomplete Cloudflare reconciliation visible and retryable.
- **Stronger new unlisted URLs** — newly generated unlisted and protected slugs
  combine a memorable prefix with 128 bits of opaque capability entropy. Short
  drops and every existing word-only URL keep their previous behavior.
- **Cross-platform and release proofs** — CI now covers Node 20/22 on Linux and
  Windows, plus committed UI bundle, package, and Docker checks on Linux.

### Changed

- **Explicit target adoption** — unrelated existing Cloudflare projects are not
  silently managed. Legacy links without a recorded account/project stay
  readable and require **Attach selected project** before sync, rename, expiry,
  or revoke.
- **Direct deploy separation** — `pagecast pages deploy` uses target/branch-scoped
  staging and never changes the managed `/p/...` publication selection. It still
  replaces the named Pages project's contents.
- **Telemetry consent** — genuinely fresh installs send no telemetry until
  `pagecast telemetry enable`. Existing persisted choices and explicit
  environment overrides remain compatible.
- **Actual Cloudflare origin** — published URLs and social metadata use the
  production origin returned by deployment rather than assuming a project-name
  hostname.
- **Explicit vanity-link semantics** — custom slugs without the 128-bit
  capability suffix, including the goal URL, are recorded as public drops;
  existing word-only links retain their legacy classification and URL.
- **Native build shell** — source-folder commands use `sh -lc` on POSIX and
  `%ComSpec% /d /s /c` on Windows. Command syntax itself is still
  platform-specific.
- **Pinned publisher toolchain** — native and Docker publishing share the exact
  Wrangler `4.86.0` pin from `src/platform.js`; an exact-version override is
  available only for tests and deliberate local compatibility work.
- **Package boundary and versions** — the root export now has an explicit
  compatibility-preserving `src/index.js` boundary. npm package, Chrome
  extension, Codex skill, and Claude plugin metadata are aligned at `0.5.0`.

### Upgrade notes

- Restart any v0.4 background process once so v0.5 can own the workspace lease
  and authenticated command descriptor. Reload/update the bundled extension at
  the same time; old extension code cannot complete the new CSRF handshake.
- Existing URLs and persisted state are not rotated. For unattributed legacy
  links, select the original Cloudflare project and explicitly attach each link
  before attempting a mutation.
- A repository administrator must enable the new CI jobs as required `main`
  checks after merge; branch-protection settings cannot be changed by this PR.

## 0.4.0 — 2026-07-08

### Added

- **MCP server support** — `pagecast mcp` now runs a local stdio Model Context
  Protocol server with tools for status, page listing, content/file publishing,
  and publication revocation. (#16)
- **Agent-safe publishing defaults** — MCP `publish_content` writes supplied
  HTML/Markdown into isolated Pagecast storage, while `publish_file` excludes
  sibling assets unless both `includeAssets` and `confirmAssets` are set. (#16)
- **MCP documentation** — README now includes MCP client configuration, tool
  behavior, example arguments, and the current org/VPN deployment boundary.

### Fixed

- **Stdio response ordering** — MCP requests received together are handled
  serially so clients see responses in request order. (#16)

## 0.3.0 — 2026-07-07

### Added

- **Cloudflare sync-back** — import existing published Pages links into the
  dashboard, including pages created outside the current local workspace. (#15)
- **Preview workbench** — selected pages now show an embedded desktop/mobile
  preview with centered controls and a denser operator layout. (#15)
- **Persistent local URL** — macOS users can install `http://pagecast.localhost`
  and a login service so Pagecast can stay reachable after restart without a
  visible port. (#15)
- **Release automation** — GitHub releases now publish the npm package, push a
  GHCR Docker image, and attach a packaged Chrome extension zip.

### Fixed

- **Saved edits publish in place** — editing an already-published page now syncs
  the existing public URL instead of only saving a local draft. (#15)
- **Portless URL safety** — Pagecast falls back to the actual admin URL when the
  installed macOS redirect points at a different active port. (#15)

## 0.2.0 — 2026-06-26

### Added

- **Memorable links** — published pages now get human-readable word-slugs
  (e.g. `/p/hollow-paperclip/`) instead of a random token tail. This legacy
  unlisted URL shape remains supported. (#10)
- **Advanced publish settings** — a "Publish as a drop" toggle in the admin UI
  mints a short, shareable (guessable) link; the default stayed a longer
  unlisted word-only link. (#11)
- **Docker support** — a single image runs the dashboard *and* every
  publish/deploy command. Ships a Dockerfile, Compose file, and headless CLI
  usage with a scoped `CLOUDFLARE_API_TOKEN`. (#9)
- **Deploy history** — view and remove old whole-site Cloudflare Pages
  deployment snapshots from the admin UI (**Settings → Deploy history**) or the
  terminal: `pagecast pages deployments list|delete|prune`. (#6)
- **Anonymous usage telemetry (originally opt-out)** — reports only the command name,
  pagecast/Node version, and OS/arch; never file contents, paths, published
  URLs, or Cloudflare tokens. Off in CI by default; disable with
  `pagecast telemetry disable`, `PAGECAST_TELEMETRY=0`, or `DO_NOT_TRACK=1`. (#12)

### Fixed

- **Windows compatibility** — spawn `npx` via the shell and accept Windows-style
  paths so publish and deploy work on Windows. (#8)

## 0.1.6

- **Expiring URLs** — edge-enforced link expiry (default 30d, configurable via
  `--expires <7d|12h|never>`), enforced by a generated Cloudflare Pages
  Function. (#5)
