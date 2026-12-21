#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { promises as fs, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import {
  addCloudflarePagesDomain,
  createConfigStore,
  createReportStore,
  deleteCloudflarePagesDeployment,
  deployCloudflarePagesSite,
  getCloudflarePagesDomain,
  getCloudflarePagesStatus,
  getGoalStatus,
  listCloudflarePagesDeployments,
  listCloudflarePagesProjects,
  pruneCloudflarePagesDeployments,
  publishGoalProgress,
  publishReportSnapshot,
  rollbackWorkerPublication,
  removeCloudflarePagesDomain,
  setupCloudflareFeedback,
  setupCloudflarePages,
  startServers,
  stopGoalProgress
} from "./server.js";
import {
  PORTLESS_LOCAL_URL,
  PF_LAUNCH_DAEMON_LABEL,
  PF_LAUNCH_DAEMON_PATH,
  PF_RULES_PATH,
  backgroundLaunchAgentLabel,
  backgroundLaunchAgentPath,
  buildBackgroundLaunchAgentPlist,
  buildLocalUrlInstallScript,
  buildLocalUrlRemoveScript,
  launchGuiDomain,
  pfRulesTargetPortMatches
} from "./local-system.js";
import { startMcpStdioServer } from "./mcp.js";
import {
  initializePagecastHome,
  resolvePagecastHomePaths
} from "./pagecast-home.js";
import { resolvePathArgument } from "./path-token.js";
import {
  WorkspaceLease,
  readRuntimeDescriptor,
  tryInvokeLiveCommand
} from "./state-coordinator.js";
import { classifyCommand, createReporter, resolveTelemetry } from "./telemetry.js";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageVersion = createRequire(import.meta.url)("../package.json").version;
function explicitDataDirFromArgs(args = process.argv.slice(2)) {
  for (let index = 0; index < args.length; index += 1) {
    const value = String(args[index] || "");
    if (value.startsWith("--data-dir=")) {
      return value.slice("--data-dir=".length);
    }
    if (value === "--data-dir") {
      return String(args[index + 1] || "");
    }
  }
  return "";
}

// Managed publications are owned by one per-user Pagecast Home. An explicit
// data directory remains a fully isolated profile for CI and advanced use.
const explicitDataDir = explicitDataDirFromArgs();
const homePaths = resolvePagecastHomePaths({
  cwd: process.cwd(),
  explicitDataDir
});
const dataDir = homePaths.dataDir;
const staticDir = path.join(packageRoot, "public");
const cliPath = fileURLToPath(import.meta.url);
const backgroundPidPath = path.join(dataDir, "pagecast.pid");
const execFileAsync = promisify(execFile);
const PROCESS_LOOKUP_TIMEOUT_MS = 1000;
const WINDOWS_PROCESS_LOOKUP_TIMEOUT_MS = 5000;
let homeInitialization = null;

async function initializeCliHome() {
  try {
    return await initializePagecastHome({
      cwd: process.cwd(),
      explicitDataDir
    });
  } catch (error) {
    if (error?.code !== "PAGECAST_WORKSPACE_BUSY" || homePaths.isolated) {
      throw error;
    }
    const routed = await tryInvokeLiveCommand(
      dataDir,
      "register_workspace",
      {
        cwd: process.cwd(),
        workspaceDataDir: homePaths.workspaceDataDir
      },
      { fetchImpl: fetch }
    );
    if (routed !== null) return routed;
    throw error;
  }
}

function openBrowser(url) {
  const platform = process.platform;
  const command =
    platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // Headless or no browser available — the printed URL is the fallback.
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isPagecastAdminStatus(value) {
  return (
    value?.admin?.ok === true &&
    value.admin.product === "pagecast" &&
    value.admin.protocolVersion === 1
  );
}

async function dashboardReady(url) {
  try {
    const response = await fetch(`${url}/api/status`, {
      signal: AbortSignal.timeout(750)
    });
    if (!response.ok) return false;
    return isPagecastAdminStatus(await response.json());
  } catch {
    return false;
  }
}

export async function waitForDashboard(
  urlOrResolver,
  { timeoutMs = 5000, intervalMs = 150, dashboardReadyImpl = dashboardReady } = {}
) {
  const resolveUrl =
    typeof urlOrResolver === "function" ? urlOrResolver : async () => urlOrResolver;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const currentUrl = await resolveUrl();
    if (currentUrl && (await dashboardReadyImpl(currentUrl))) {
      return true;
    }
    await sleep(intervalMs);
  }
  return false;
}

async function readBackgroundPid() {
  const processInfo = await readBackgroundProcess();
  return processInfo.pid;
}

async function readBackgroundProcess() {
  try {
    const raw = await fs.readFile(backgroundPidPath, "utf8");
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      const parsed = JSON.parse(trimmed);
      const pid = Number(parsed.pid);
      return {
        pid: Number.isInteger(pid) && pid > 0 ? pid : null,
        command: Array.isArray(parsed.command) ? parsed.command.map(String) : []
      };
    }
    const pid = Number(trimmed);
    return { pid: Number.isInteger(pid) && pid > 0 ? pid : null, command: [] };
  } catch {
    return { pid: null, command: [] };
  }
}

function processIsRunning(pid) {
  if (!pid) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function readProcessCommand(pid) {
  if (process.platform === "win32") {
    return readWindowsProcessCommand(pid);
  }
  try {
    const { stdout } = await execFileAsync("ps", ["-p", String(pid), "-o", "command="], {
      timeout: PROCESS_LOOKUP_TIMEOUT_MS
    });
    return stdout.trim();
  } catch {
    return "";
  }
}

async function readWindowsProcessCommand(pid) {
  const normalizedPid = Number(pid);
  if (!Number.isInteger(normalizedPid) || normalizedPid <= 0) {
    return "";
  }
  const powershellQuery = `$process = Get-CimInstance Win32_Process -Filter "ProcessId = ${normalizedPid}"; if ($process) { $process.CommandLine }`;
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", powershellQuery],
      { timeout: WINDOWS_PROCESS_LOOKUP_TIMEOUT_MS, windowsHide: true }
    );
    return stdout.trim();
  } catch {
    try {
      const { stdout } = await execFileAsync(
        "wmic",
        ["process", "where", `ProcessId=${normalizedPid}`, "get", "CommandLine", "/value"],
        { timeout: WINDOWS_PROCESS_LOOKUP_TIMEOUT_MS, windowsHide: true }
      );
      const line = stdout
        .split(/\r?\n/)
        .map((value) => value.trim())
        .find((value) => value.startsWith("CommandLine="));
      return line ? line.slice("CommandLine=".length).trim() : "";
    } catch {
      return "";
    }
  }
}

async function backgroundProcessMatches(processInfo) {
  if (!processInfo?.pid) {
    return false;
  }
  const command = await readProcessCommand(processInfo.pid);
  if (!command) {
    return false;
  }
  const runsPagecastServe = (cli) => command.includes(cli) && /\bserve\b/.test(command);
  if (processInfo.command?.length) {
    const [nodeExecutable, recordedCliPath] = processInfo.command;
    return command.includes(nodeExecutable) && runsPagecastServe(recordedCliPath || cliPath);
  }
  return runsPagecastServe(cliPath);
}

async function removeBackgroundPid() {
  await fs.rm(backgroundPidPath, { force: true }).catch(() => {});
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function configuredLocalUrls({
  workspaceDataDir = dataDir,
  env = process.env
} = {}) {
  const store = createConfigStore({ dataDir: workspaceDataDir });
  await store.init({ persist: false });
  const { local } = store.get();
  const runtime = await readRuntimeDescriptor(workspaceDataDir);
  let runtimeAdminUrl = null;
  try {
    runtimeAdminUrl = runtime?.adminUrl ? new URL(runtime.adminUrl) : null;
  } catch {
    runtimeAdminUrl = null;
  }
  const runtimeHost = runtimeAdminUrl?.hostname.replace(/^\[|\]$/g, "") || "";
  const configuredBindHost = String(env.HOST || "127.0.0.1").trim();
  const transportHost =
    runtimeHost ||
    (configuredBindHost === "0.0.0.0" || configuredBindHost === "::"
      ? "127.0.0.1"
      : configuredBindHost);
  const transportHostForUrl = transportHost.includes(":")
    ? `[${transportHost.replace(/^\[|\]$/g, "")}]`
    : transportHost;
  const displayHost = runtimeHost && runtimeHost !== "127.0.0.1" ? runtimeHost : local.hostname;
  const displayHostForUrl = displayHost.includes(":")
    ? `[${displayHost.replace(/^\[|\]$/g, "")}]`
    : displayHost;
  const adminPort = runtimeAdminUrl?.port || local.adminPort;
  return {
    adminUrl: runtime?.adminUrl || `http://${transportHostForUrl}:${local.adminPort}`,
    publicUrl: `http://${transportHostForUrl}:${local.publicPort}`,
    displayAdminUrl: `http://${displayHostForUrl}:${adminPort}`,
    displayPublicUrl: `http://${displayHostForUrl}:${local.publicPort}`
  };
}

async function confirmPrompt(question) {
  if (!process.stdin.isTTY) {
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(question);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

function requireMacos(feature) {
  if (process.platform !== "darwin") {
    throw new Error(`${feature} is currently available on macOS only.`);
  }
}

function runInherited(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} failed${signal ? ` (${signal})` : ` with exit ${code}`}.`));
    });
  });
}

async function runPrivilegedScript(script) {
  await runInherited("sudo", ["/bin/sh", "-c", script]);
}

async function launchctl(args, { ignoreError = false } = {}) {
  try {
    return await execFileAsync("launchctl", args, { timeout: 5000 });
  } catch (error) {
    if (ignoreError) {
      return { stdout: "", stderr: error.stderr || error.message || "" };
    }
    throw error;
  }
}

function backgroundServiceConfig() {
  const label = backgroundLaunchAgentLabel(process.cwd());
  const plistPath = backgroundLaunchAgentPath({ label });
  const domain = launchGuiDomain();
  return {
    label,
    plistPath,
    domain,
    target: `${domain}/${label}`,
    stdoutPath: path.join(dataDir, "pagecast.launchd.out.log"),
    stderrPath: path.join(dataDir, "pagecast.launchd.err.log")
  };
}

async function backgroundServiceState() {
  const config = backgroundServiceConfig();
  const installed = await fileExists(config.plistPath);
  const loaded = await launchctl(["print", config.target], { ignoreError: true }).then(
    (result) => Boolean(result.stdout),
    () => false
  );
  return { ...config, installed, loaded };
}

async function stopManagedBackgroundProcess() {
  const processInfo = await readBackgroundProcess();
  if (processIsRunning(processInfo.pid) && (await backgroundProcessMatches(processInfo))) {
    process.kill(processInfo.pid, "SIGTERM");
    await sleep(250);
    await removeBackgroundPid();
    return true;
  }
  await removeBackgroundPid();
  return false;
}

function adminPortFromUrl(adminUrl) {
  try {
    const parsed = new URL(adminUrl);
    if (parsed.port) {
      return Number(parsed.port);
    }
    return parsed.protocol === "http:" ? 80 : parsed.protocol === "https:" ? 443 : null;
  } catch {
    return null;
  }
}

async function portlessLocalUrlInstalled({ targetPort } = {}) {
  if (process.platform !== "darwin") {
    return false;
  }
  const installed = (await fileExists(PF_RULES_PATH)) && (await fileExists(PF_LAUNCH_DAEMON_PATH));
  if (!installed || targetPort === undefined) {
    return installed;
  }
  const rules = await fs.readFile(PF_RULES_PATH, "utf8").catch(() => null);
  return rules ? pfRulesTargetPortMatches(rules, targetPort) : false;
}

async function preferredAdminUrl(urls) {
  const adminPort = adminPortFromUrl(urls.adminUrl);
  const displayAdminUrl = urls.displayAdminUrl || urls.adminUrl;
  return adminPort && (await portlessLocalUrlInstalled({ targetPort: adminPort }))
    ? PORTLESS_LOCAL_URL
    : displayAdminUrl;
}

// First-run notice (stderr, so it never pollutes --json stdout).
function printTelemetryNotice() {
  process.stderr.write(
    [
      "Pagecast collects anonymous usage stats (which command ran, version, OS) to guide development.",
      "No file contents, paths, URLs, or account info are ever sent.",
      "Telemetry is enabled by default. Disable it anytime with `pagecast telemetry disable`, PAGECAST_TELEMETRY=0, or DO_NOT_TRACK=1.",
      ""
    ].join("\n")
  );
}

// Resolve telemetry settings, show the one-time notice, and return a reporter.
// Always returns a usable reporter; any failure degrades to a silent no-op so
// telemetry can never break or slow a command.
async function setupTelemetry() {
  const noop = { record: async () => false, enabled: false };
  const lease = new WorkspaceLease(dataDir);
  let store;
  try {
    await lease.acquire({ capability: randomBytes(32).toString("base64url") });
    store = createConfigStore({ dataDir });
    await store.init();
    const cfg = store.get();
    const { enabled } = resolveTelemetry({ configEnabled: cfg.telemetry, env: process.env });
    if (!enabled) {
      return noop;
    }
    const anonId = cfg.telemetryId || (await store.ensureTelemetryId());
    if (!cfg.telemetryNotified) {
      printTelemetryNotice();
      await store.markTelemetryNotified();
    }
    return createReporter({ enabled: true, version: packageVersion, anonId, env: process.env });
  } catch {
    return noop;
  } finally {
    await lease.release().catch(() => {});
  }
}

const VALUE_FLAGS = new Set([
  "account",
  "account-id",
  "branch",
  "backend",
  "context-id",
  "data-dir",
  "expires",
  "host",
  "keep",
  "label",
  "item-key",
  "mode",
  "origin",
  "owner",
  "owner-id",
  "output",
  "password",
  "path-token",
  "port",
  "project",
  "project-name",
  "profile",
  "public-port",
  "slug",
  "token",
  "update"
]);

function parseFlags(args) {
  const flags = new Set();
  const options = {};
  const positionals = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const withoutPrefix = arg.slice(2);
      const equalsIndex = withoutPrefix.indexOf("=");
      const key = equalsIndex >= 0 ? withoutPrefix.slice(0, equalsIndex) : withoutPrefix;
      if (equalsIndex >= 0) {
        options[key] = withoutPrefix.slice(equalsIndex + 1);
      } else if (VALUE_FLAGS.has(key)) {
        const next = args[i + 1];
        if (typeof next === "string" && !next.startsWith("--")) {
          options[key] = next;
          i += 1;
        } else {
          options[key] = "";
        }
      } else {
        flags.add(key);
      }
    } else {
      positionals.push(arg);
    }
  }
  return { flags, options, positionals };
}

function optionValue(parsed, ...names) {
  for (const name of names) {
    if (typeof parsed.options[name] === "string" && parsed.options[name].trim()) {
      return parsed.options[name];
    }
  }
  return "";
}

function wantsJson(parsed) {
  return parsed.flags.has("json") || optionValue(parsed, "output") === "json";
}

function errorCode(statusCode) {
  if (statusCode === 400) {
    return "usage_error";
  }
  if (statusCode === 401) {
    return "auth_required";
  }
  if (statusCode === 404) {
    return "not_found";
  }
  if (statusCode === 409) {
    return "conflict";
  }
  if (statusCode >= 500) {
    return "provider_error";
  }
  return "error";
}

function printError(error, json) {
  const statusCode = error.statusCode || 500;
  const payload = {
    ok: false,
    code: errorCode(statusCode),
    error: error.message,
    statusCode
  };
  if (json) {
    console.log(JSON.stringify(payload));
  } else {
    console.error(error.message);
  }
  process.exit(statusCode === 400 ? 2 : 1);
}

function pagesOptions(parsed) {
  return {
    projectName: optionValue(parsed, "project", "project-name"),
    accountId: optionValue(parsed, "account", "account-id"),
    branch: optionValue(parsed, "branch") || "main"
  };
}

function printDeployResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  console.log(`Deployed: ${result.url}`);
  if (result.deploymentUrl && result.deploymentUrl !== result.url) {
    console.log(`Deployment URL: ${result.deploymentUrl}`);
  }
}

function printSetupResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  const projectName = result.config?.pages?.projectName || result.cloudflare?.selectedProject?.name || "pagecast";
  const accountName = result.cloudflare?.account?.name || result.config?.pages?.accountName || "Cloudflare account";
  console.log(`Cloudflare Pages ready: ${projectName}`);
  console.log(`Account: ${accountName}`);
}

function printStatusResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  const status = result.cloudflare.loggedIn ? "connected" : "not connected";
  console.log(`Cloudflare: ${status}`);
  console.log(`Project: ${result.cloudflare.projectName}`);
  if (result.cloudflare.accountName) {
    console.log(`Account: ${result.cloudflare.accountName}`);
  }
  console.log(`URL: ${result.cloudflare.baseUrl}`);
}

function printDomainResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  const domain = result.customDomain;
  if (!domain) {
    console.log("Custom domain: not set");
    console.log(`URL: ${result.publicBaseUrl}`);
    if (result.removed) {
      console.log(`Removed ${result.removed}.`);
    }
    if (result.removedRemotely) {
      console.log(
        `${result.removedRemotely} is no longer attached at Cloudflare; links fall back to the pages.dev origin.`
      );
    }
  } else {
    console.log(`Custom domain: ${domain.name} (${domain.status})`);
    console.log(`URL: ${result.publicBaseUrl}`);
    if (result.adopted) {
      console.log("Adopted the domain already attached to this project at Cloudflare.");
    }
    if (domain.error) {
      console.log(`Cloudflare reports: ${domain.error}`);
    }
    if (domain.status !== "active") {
      // Links keep pointing at pages.dev until Cloudflare serves the hostname,
      // so say so rather than let the operator assume it is live.
      console.log("Links keep using the pages.dev origin until the domain is active.");
      // Which half is outstanding, so a domain sitting at pending for an hour
      // is not just "pending" with no way to tell what to fix.
      if (result.progress?.validation) {
        console.log(`DNS validation: ${result.progress.validation}`);
      }
      if (result.progress?.verification) {
        console.log(`Certificate: ${result.progress.verification}`);
      }
      if (result.dns?.instructions) {
        console.log("");
        console.log(result.dns.instructions);
      }
    }
  }
  if (result.rebased > 0) {
    console.log(`Re-hosted ${result.rebased} existing link${result.rebased === 1 ? "" : "s"}.`);
  }
  if (result.staleMetadata > 0) {
    console.log(
      `${result.staleMetadata} live page${result.staleMetadata === 1 ? "" : "s"} still ` +
        "carry the previous origin in their social metadata. Re-publish to refresh it."
    );
  }
  for (const name of result.unadopted || []) {
    // Actionable: `domain add <name>` adopts an already-attached domain rather
    // than trying to create it again.
    console.log(
      `Also attached at Cloudflare but not tracked by Pagecast: ${name} ` +
        `(\`pagecast pages domain add ${name}\` adopts it)`
    );
  }
}

function printDeploymentsResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  const deployments = result.deployments || [];
  if (deployments.length === 0) {
    console.log("No deployments found.");
    return;
  }
  for (const deployment of deployments) {
    const marker = deployment.isLive ? "● live" : "      ";
    const created = deployment.createdOn || "";
    const shortId = (deployment.shortId || deployment.id || "").padEnd(10);
    const env = (deployment.environment || "").padEnd(10);
    console.log(`${marker}  ${shortId}  ${env}  ${created}  ${deployment.url || ""}`);
  }
}

function printProjectsResult(result, json) {
  if (json) {
    console.log(JSON.stringify({ ok: true, ...result }));
    return;
  }
  if (result.projects.length === 0) {
    console.log("No Cloudflare Pages projects found.");
    return;
  }
  for (const project of result.projects) {
    const branch = project.productionBranch ? ` (${project.productionBranch})` : "";
    console.log(`${project.name}${branch}`);
  }
}

async function serve(args = []) {
  const parsed = parseFlags(args);
  const host = optionValue(parsed, "host");
  const port = optionValue(parsed, "port");
  const publicPort = optionValue(parsed, "public-port");
  const runtime = await startServers({
    dataDir,
    staticDir,
    host: host || undefined,
    adminPort: port ? Number(port) : undefined,
    publicPort: publicPort ? Number(publicPort) : undefined
  });
  const displayAdminUrl = runtime.displayAdminUrl || runtime.adminUrl;
  const adminUrl = await preferredAdminUrl({
    adminUrl: runtime.adminUrl,
    displayAdminUrl
  });
  console.log(`Pagecast admin: ${adminUrl}`);
  if (adminUrl !== runtime.adminUrl) {
    console.log(`Internal admin server: ${runtime.adminUrl}`);
  }
  console.log(
    `Local published-page server: ${runtime.displayPublicUrl || runtime.publicUrl}`
  );
  if (parsed.flags.has("no-open")) {
    console.log("Running quietly. Press Ctrl-C to stop.");
  } else {
    console.log("Opening the admin UI in your browser. Press Ctrl-C to stop.");
    openBrowser(adminUrl);
  }

  const shutdown = async () => {
    await runtime.close();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

async function background(args = []) {
  const [subcommand = "status", ...rest] = args;
  const urls = await configuredLocalUrls();

  if (subcommand === "service") {
    await backgroundService(rest);
    return;
  }

  if (subcommand === "start") {
    if (await dashboardReady(urls.adminUrl)) {
      console.log(`Pagecast is already running: ${await preferredAdminUrl(urls)}`);
      return;
    }
    const existingProcess = await readBackgroundProcess();
    if (processIsRunning(existingProcess.pid) && (await backgroundProcessMatches(existingProcess))) {
      console.log(`Pagecast background process is starting: ${urls.adminUrl}`);
      return;
    }
    await fs.mkdir(dataDir, { recursive: true });
    const child = spawn(process.execPath, [cliPath, "serve", "--no-open"], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: process.env
    });
    child.unref();
    await fs.writeFile(
      backgroundPidPath,
      `${JSON.stringify({
        pid: child.pid,
        command: [process.execPath, cliPath, "serve", "--no-open"],
        startedAt: new Date().toISOString()
      })}\n`,
      "utf8"
    );
    const ready = await waitForDashboard(async () => (await configuredLocalUrls()).adminUrl);
    const refreshed = await configuredLocalUrls();
    const adminUrl = await preferredAdminUrl(refreshed);
    console.log(
      ready
        ? `Pagecast is running: ${adminUrl}`
        : `Pagecast background process started. Try ${adminUrl} in a moment.`
    );
    return;
  }

  if (subcommand === "stop") {
    if (await stopManagedBackgroundProcess()) {
      console.log("Pagecast background process stopped.");
    } else {
      console.log("Pagecast background process is not running.");
    }
    return;
  }

  if (subcommand === "status") {
    const processInfo = await readBackgroundProcess();
    const ready = await dashboardReady(urls.adminUrl);
    const service = process.platform === "darwin" ? await backgroundServiceState() : null;
    if (ready) {
      console.log(`Pagecast is running: ${await preferredAdminUrl(urls)}`);
    } else if (processIsRunning(processInfo.pid) && (await backgroundProcessMatches(processInfo))) {
      console.log(`Pagecast background process is starting: ${await preferredAdminUrl(urls)}`);
    } else {
      console.log(`Pagecast is stopped. Start it with: pagecast background start`);
    }
    if (service?.installed) {
      console.log(`Persistent service: ${service.loaded ? "loaded" : "installed"} (${service.label})`);
    }
    return;
  }

  console.error(`Unknown background command: ${subcommand}\n`);
  usage();
  process.exit(1);
}

async function backgroundService(args = []) {
  const parsed = parseFlags(args);
  const [subcommand = "status"] = parsed.positionals;
  requireMacos("Persistent Pagecast background service");

  if (subcommand === "install") {
    await installBackgroundService();
    return;
  }

  if (subcommand === "uninstall" || subcommand === "remove") {
    await uninstallBackgroundService();
    return;
  }

  if (subcommand === "status") {
    const state = await backgroundServiceState();
    if (!state.installed) {
      console.log("Persistent service is not installed.");
      return;
    }
    console.log(`Persistent service: ${state.loaded ? "loaded" : "installed"} (${state.label})`);
    console.log(`LaunchAgent: ${state.plistPath}`);
    return;
  }

  console.error(`Unknown background service command: ${subcommand}\n`);
  usage();
  process.exit(1);
}

async function installBackgroundService() {
  const urls = await configuredLocalUrls();
  const state = await backgroundServiceState();
  const wasLoaded = state.loaded;
  await fs.mkdir(path.dirname(state.plistPath), { recursive: true });
  await fs.mkdir(dataDir, { recursive: true });
  const plist = buildBackgroundLaunchAgentPlist({
    label: state.label,
    nodePath: process.execPath,
    cliPath,
    workingDirectory: process.cwd(),
    stdoutPath: state.stdoutPath,
    stderrPath: state.stderrPath,
    pathEnv: process.env.PATH
  });
  await fs.writeFile(state.plistPath, plist, "utf8");
  await fs.chmod(state.plistPath, 0o644);
  await launchctl(["bootout", state.target], { ignoreError: true });

  const stoppedManagedProcess = await stopManagedBackgroundProcess();
  const foregroundAlreadyRunning = (await dashboardReady(urls.adminUrl)) && !stoppedManagedProcess && !wasLoaded;
  if (foregroundAlreadyRunning) {
    console.log(`Persistent service installed: ${state.plistPath}`);
    console.log("Pagecast is already running outside launchd, so the service will start on your next login/restart.");
    return;
  }

  await launchctl(["bootstrap", state.domain, state.plistPath]);
  await launchctl(["kickstart", "-k", state.target], { ignoreError: true });
  const ready = await waitForDashboard(
    async () => (await configuredLocalUrls()).adminUrl,
    { timeoutMs: 7000 }
  );
  console.log(`Persistent service installed: ${state.plistPath}`);
  console.log(
    ready
      ? `Pagecast is running: ${await preferredAdminUrl(urls)}`
      : `Pagecast service installed. Try ${await preferredAdminUrl(urls)} in a moment.`
  );
}

async function uninstallBackgroundService() {
  const state = await backgroundServiceState();
  await launchctl(["bootout", state.target], { ignoreError: true });
  await fs.rm(state.plistPath, { force: true }).catch(() => {});
  await removeBackgroundPid();
  console.log("Persistent Pagecast service removed.");
}

async function localUrl(args = []) {
  const parsed = parseFlags(args);
  const [subcommand = "status"] = parsed.positionals;
  requireMacos("Portless local URL setup");

  if (subcommand === "install" || subcommand === "setup") {
    await installLocalUrl({ yes: parsed.flags.has("yes") });
    return;
  }

  if (subcommand === "remove" || subcommand === "uninstall") {
    await removeLocalUrl({ yes: parsed.flags.has("yes") });
    return;
  }

  if (subcommand === "status") {
    await printLocalUrlStatus();
    return;
  }

  console.error(`Unknown local-url command: ${subcommand}\n`);
  usage();
  process.exit(1);
}

async function installLocalUrl({ yes = false } = {}) {
  const store = createConfigStore({ dataDir });
  await store.init({ persist: false });
  const { local } = store.get();
  if (!yes) {
    const ok = await confirmPrompt(
      `Install the macOS local redirect for ${PORTLESS_LOCAL_URL} -> 127.0.0.1:${local.adminPort}? This requires sudo. [y/N] `
    );
    if (!ok) {
      console.log("Portless local URL setup cancelled.");
      return false;
    }
  }
  await runPrivilegedScript(buildLocalUrlInstallScript({ targetPort: local.adminPort }));
  console.log(`${PORTLESS_LOCAL_URL} now forwards to the local Pagecast admin server on port ${local.adminPort}.`);
  return true;
}

async function removeLocalUrl({ yes = false } = {}) {
  if (!yes) {
    const ok = await confirmPrompt(`Remove the macOS redirect for ${PORTLESS_LOCAL_URL}? This requires sudo. [y/N] `);
    if (!ok) {
      console.log("Portless local URL removal cancelled.");
      return false;
    }
  }
  await runPrivilegedScript(buildLocalUrlRemoveScript());
  console.log(`Removed the ${PORTLESS_LOCAL_URL} redirect.`);
  return true;
}

async function printLocalUrlStatus() {
  const installed = await portlessLocalUrlInstalled();
  const daemon = await launchctl(["print", `system/${PF_LAUNCH_DAEMON_LABEL}`], { ignoreError: true });
  console.log(`Portless local URL: ${installed ? "installed" : "not installed"}`);
  console.log(`URL: ${PORTLESS_LOCAL_URL}`);
  if (installed) {
    console.log(`Rules: ${PF_RULES_PATH}`);
    console.log(`LaunchDaemon: ${PF_LAUNCH_DAEMON_PATH}`);
    console.log(`Boot loader: ${daemon.stdout ? "loaded" : "not loaded"}`);
  }
}

async function setupLocalUrl(args = []) {
  const parsed = parseFlags(args);
  requireMacos("Pagecast local URL setup");
  const yes = parsed.flags.has("yes");
  if (!yes) {
    const ok = await confirmPrompt(
      [
        `Set up ${PORTLESS_LOCAL_URL} without a visible port and install Pagecast as a login service?`,
        "This writes a local /etc/hosts entry, a pf redirect, a root LaunchDaemon for the redirect,",
        "and a user LaunchAgent for Pagecast. The redirect step requires sudo. [y/N] "
      ].join("\n")
    );
    if (!ok) {
      console.log("Setup cancelled.");
      return;
    }
  }
  const installed = await installLocalUrl({ yes: true });
  if (!installed) {
    return;
  }
  await installBackgroundService();
  console.log(`Open Pagecast at ${PORTLESS_LOCAL_URL}`);
}

async function openLocalDashboard() {
  let urls = await configuredLocalUrls();
  if (!(await dashboardReady(urls.adminUrl))) {
    await background(["start"]);
    urls = await configuredLocalUrls();
  }
  const adminUrl = await preferredAdminUrl(urls);
  openBrowser(adminUrl);
  console.log(`Opened Pagecast: ${adminUrl}`);
}

async function publish(args) {
  const parsed = parseFlags(args);
  const json = wantsJson(parsed);
  if (parsed.positionals[0] === "site") {
    await deploySite([], { ...parsed, positionals: parsed.positionals.slice(1) });
    return;
  }
  const label = optionValue(parsed, "label");
  const passwordProvided = Object.prototype.hasOwnProperty.call(parsed.options, "password");
  const password = optionValue(parsed, "password");
  const disableProtection = parsed.flags.has("no-password");
  const expires = optionValue(parsed, "expires"); // e.g. 7d, 12h, never (empty = default)
  const pathToken = Object.prototype.hasOwnProperty.call(parsed.options, "path-token")
    ? parsed.options["path-token"]
    : undefined;

  if (passwordProvided && disableProtection) {
    printError({ message: "Use either --password or --no-password, not both.", statusCode: 400 }, json);
    return;
  }
  if (passwordProvided && !password) {
    printError(
      { message: "--password cannot be empty. Provide a value, or use --no-password to remove protection.", statusCode: 400 },
      json
    );
    return;
  }

  try {
    const reportPath = resolvePathArgument({
      positionalPath: parsed.positionals[0],
      pathToken
    });
    const result = await publishReportSnapshot({
      path: reportPath,
      label,
      password,
      disableProtection,
      expires,
      contextId: optionValue(parsed, "context-id"),
      workspaceId: homeInitialization?.workspaceId || dataDir,
      itemKey: optionValue(parsed, "item-key"),
      mode: optionValue(parsed, "mode"),
      newLink: parsed.flags.has("new-link"),
      update: optionValue(parsed, "update"),
      backend: optionValue(parsed, "backend") || "pages",
      nonInteractive: parsed.flags.has("non-interactive"),
      env: process.env,
      dataDir
    });
    if (json) {
      console.log(JSON.stringify({ ok: true, ...result }));
    } else {
      console.log(`${result.action === "updated" ? "Updated" : "Published"}: ${result.url}`);
      if (result.passwordProtected) {
        console.log("Password protection: on (visitors must enter the password).");
      }
      console.log(
        result.expiresAt
          ? `Expires: ${new Date(result.expiresAt).toISOString()}`
          : "Expires: never"
      );
    }
  } catch (error) {
    printError(error, json);
  }
}

async function workers(args) {
  const [subcommand, ...rest] = args;
  const parsed = parseFlags(rest);
  const json = wantsJson(parsed);
  const configStore = createConfigStore({ dataDir });
  try {
    await configStore.init();
    if (subcommand === "connect") {
      const result = await configStore.connectWorker({
        origin: optionValue(parsed, "origin"), ownerId: optionValue(parsed, "owner", "owner-id"),
        token: optionValue(parsed, "token"), allowLoopbackHttp: parsed.flags.has("allow-loopback-http")
      });
      const profile = result.workers.profiles.find((item) => item.profileId === result.workers.activeProfileId);
      console.log(json ? JSON.stringify({ ok: true, worker: profile }) : `Connected Worker: ${profile.origin}`);
      return;
    }
    if (subcommand === "disconnect") {
      const result = await configStore.disconnectWorker(optionValue(parsed, "profile") || undefined);
      console.log(json ? JSON.stringify({ ok: true, workers: result.workers }) : "Worker connection removed.");
      return;
    }
    if (subcommand === "status") {
      const { profile, client } = await configStore.workerClient(optionValue(parsed, "profile") || undefined);
      const capability = await client.capabilities();
      const result = { origin: profile.origin, ownerId: profile.ownerId, health: { ok: true, checkedAt: new Date().toISOString(), ...capability } };
      console.log(json ? JSON.stringify({ ok: true, worker: result }) : `Worker ready: ${result.origin}`);
      return;
    }
    const store = createReportStore({ dataDir });
    await store.init({ persist: false });
    const publicationToken = parsed.positionals[0] || "";
    const match = store.findPublication(publicationToken);
    if (subcommand === "migrate") {
      if (!match || match.publication.target?.backend === "workers" || match.report.importedFromCloudflare || !match.report.sourcePath) {
        throw { message: "This Pages publication has no recoverable local source and remains Pages-only.", statusCode: 409 };
      }
      const migrationPassword = optionValue(parsed, "password");
      if (match.report.passwordProtected && migrationPassword.length < 12) {
        throw { message: "Migrating a protected Pages publication requires a new Worker --password of at least 12 characters.", statusCode: 400 };
      }
      const result = await publishReportSnapshot({ path: match.report.sourcePath, label: match.publication.label, backend: "workers", newLink: true, password: migrationPassword, expiresAt: match.publication.expiresAt || null, linkKind: match.publication.drop === true ? "public" : "unlisted", drop: match.publication.drop === true, attachToReportId: match.report.id, dataDir, workspaceId: homeInitialization?.workspaceId || dataDir });
      console.log(json ? JSON.stringify({ ok: true, ...result, preservedPagesUrl: match.publication.publicUrl }) : `Migrated to Worker: ${result.url}\nPages link preserved: ${match.publication.publicUrl}`);
      return;
    }
    if (!match?.publication?.target || match.publication.target.backend !== "workers") {
      throw { message: "That publication is not a Worker-backed Pagecast link.", statusCode: 404 };
    }
    const { client } = await configStore.workerClient(match.publication.target.profileId);
    if (subcommand === "versions") {
      const result = await client.listVersions(match.publication.target.publicationId);
      console.log(json ? JSON.stringify({ ok: true, ...result }) : result.versions.map((version) => `${version.versionNumber}\t${version.id}\t${version.status}`).join("\n"));
      return;
    }
    if (subcommand === "rollback") {
      const versionId = parsed.positionals[1] || "";
      if (!versionId) throw { message: "Usage: pagecast workers rollback <publication-token> <version-id>", statusCode: 400 };
      const result = await rollbackWorkerPublication({ token: publicationToken, versionId, dataDir });
      console.log(json ? JSON.stringify({ ok: true, ...result }) : `Rolled back ${publicationToken}.`);
      return;
    }
    throw { message: `Unknown workers command: ${subcommand || ""}`, statusCode: 400 };
  } catch (error) { printError(error, json); }
}

async function mcp(args) {
  const explicitSubcommand = args[0] && !args[0].startsWith("--") ? args[0] : "stdio";
  const rest = explicitSubcommand === "stdio" && args[0]?.startsWith("--") ? args : args.slice(1);
  const subcommand = explicitSubcommand;
  const parsed = parseFlags(rest);
  const mcpDataDir = optionValue(parsed, "data-dir") || dataDir;

  if (subcommand === "stdio") {
    await startMcpStdioServer({
      dataDir: mcpDataDir,
      version: packageVersion,
      workspaceId: homeInitialization?.workspaceId || mcpDataDir
    });
    return;
  }

  console.error(`Unknown mcp command: ${subcommand || ""}\n`);
  usage();
  process.exit(1);
}

async function deploySite(args, parsed = parseFlags(args)) {
  const json = wantsJson(parsed);
  const sourceDir = parsed.positionals[0];
  const { projectName, accountId, branch } = pagesOptions(parsed);

  try {
    const result = await deployCloudflarePagesSite({
      sourceDir,
      projectName,
      accountId,
      branch,
      dataDir
    });
    printDeployResult(result, json);
  } catch (error) {
    printError(error, json);
  }
}

async function pages(args) {
  const [subcommand, ...rest] = args;
  const parsed = parseFlags(rest);
  const json = wantsJson(parsed);
  const { projectName, accountId, branch } = pagesOptions(parsed);

  try {
    if (subcommand === "setup") {
      const result = await setupCloudflarePages({
        projectName,
        accountId,
        branch,
        dataDir
      });
      printSetupResult(result, json);
      return;
    }

    if (subcommand === "status") {
      const result = await getCloudflarePagesStatus({ dataDir });
      printStatusResult(result, json);
      return;
    }

    if (subcommand === "projects" && parsed.positionals[0] === "list") {
      const result = await listCloudflarePagesProjects({
        accountId,
        dataDir
      });
      printProjectsResult(result, json);
      return;
    }

    if (subcommand === "domain") {
      await pagesDomain(parsed.positionals, parsed);
      return;
    }

    if (subcommand === "deploy") {
      await deploySite(rest);
      return;
    }

    if (subcommand === "deployments") {
      await deployments(parsed.positionals, parsed);
      return;
    }

    console.error(`Unknown pages command: ${[subcommand, ...parsed.positionals].filter(Boolean).join(" ")}\n`);
    usage();
    process.exit(1);
  } catch (error) {
    printError(error, json);
  }
}

// `pagecast pages domain [add <domain> | status | remove [<domain>]]`.
// Bare `domain` and `domain status` are the same reconcile-and-report call, so
// checking on a pending domain is the obvious thing to type.
async function pagesDomain(positionals, parsed) {
  const [subcommand, ...rest] = positionals;
  const json = wantsJson(parsed);

  try {
    if (subcommand === "add") {
      const domain = rest[0];
      if (!domain) {
        printError({ message: "Usage: pagecast pages domain add <domain>", statusCode: 400 }, json);
        return;
      }
      printDomainResult(await addCloudflarePagesDomain({ domain, dataDir }), json);
      return;
    }

    if (subcommand === "remove") {
      printDomainResult(
        await removeCloudflarePagesDomain({ domain: rest[0] || "", dataDir }),
        json
      );
      return;
    }

    if (subcommand === "status" || subcommand === "list" || !subcommand) {
      printDomainResult(await getCloudflarePagesDomain({ dataDir }), json);
      return;
    }

    printError(
      {
        message: `Unknown domain command: ${subcommand}. Use add, status, or remove.`,
        statusCode: 400
      },
      json
    );
  } catch (error) {
    printError(error, json);
  }
}

async function deployments(positionals, parsed) {
  const [subcommand, ...rest] = positionals;
  const json = wantsJson(parsed);
  const accountId = optionValue(parsed, "account", "account-id");

  if (subcommand === "list" || !subcommand) {
    const result = await listCloudflarePagesDeployments({ accountId, dataDir });
    printDeploymentsResult(result, json);
    return;
  }

  if (subcommand === "delete") {
    const id = rest[0];
    if (!id) {
      printError({ message: "Usage: pagecast pages deployments delete <id>", statusCode: 400 }, json);
      return;
    }
    const result = await deleteCloudflarePagesDeployment({
      id,
      force: parsed.flags.has("force"),
      accountId,
      dataDir
    });
    if (json) {
      console.log(JSON.stringify({ ok: true, ...result }));
    } else {
      console.log(`Removed deployment ${result.id}.`);
    }
    return;
  }

  if (subcommand === "prune") {
    const keepCount = Number(optionValue(parsed, "keep"));
    if (!Number.isInteger(keepCount) || keepCount < 1) {
      printError({ message: "Usage: pagecast pages deployments prune --keep <N>", statusCode: 400 }, json);
      return;
    }
    if (!parsed.flags.has("yes")) {
      if (json || !process.stdin.isTTY) {
        printError(
          { message: "Refusing to prune without confirmation. Re-run with --yes.", statusCode: 400 },
          json
        );
        return;
      }
      const ok = await confirmPrompt(
        `Delete all but the ${keepCount} most recent deployments? This can't be undone. [y/N] `
      );
      if (!ok) {
        console.log("Cancelled.");
        return;
      }
    }
    const result = await pruneCloudflarePagesDeployments({ keep: keepCount, accountId, dataDir });
    if (json) {
      console.log(JSON.stringify({ ok: true, ...result }));
    } else {
      console.log(`Removed ${result.pruned} deployment(s); kept the ${result.kept} most recent.`);
      if (result.failed.length > 0) {
        console.log(`${result.failed.length} could not be deleted.`);
      }
    }
    return;
  }

  console.error(`Unknown deployments command: ${subcommand || ""}\n`);
  usage();
  process.exit(1);
}

async function feedback(args) {
  const [subcommand, ...rest] = args;
  const parsed = parseFlags(rest);
  const json = wantsJson(parsed);
  const accountId = optionValue(parsed, "account", "account-id");

  try {
    if (subcommand === "setup") {
      const result = await setupCloudflareFeedback({ accountId, dataDir });
      if (json) {
        console.log(JSON.stringify({ ok: true, ...result }));
      } else if (result.feedback?.url) {
        console.log(`Feedback ready: ${result.feedback.url}`);
        console.log("Reactions + view analytics now attach to pages you publish.");
      } else {
        console.log("Feedback setup did not complete.");
      }
      return;
    }

    if (subcommand === "status") {
      const status = await getCloudflarePagesStatus({ dataDir });
      const fb = status.config?.feedback;
      if (json) {
        console.log(JSON.stringify({ ok: true, feedback: fb || null }));
      } else if (fb?.url) {
        console.log(`Feedback: enabled (${fb.url})`);
      } else {
        console.log("Feedback: not set up. Run `pagecast feedback setup`.");
      }
      return;
    }

    console.error(`Unknown feedback command: ${subcommand || ""}\n`);
    usage();
    process.exit(1);
  } catch (error) {
    printError(error, json);
  }
}

async function goal(args) {
  const [subcommand, ...rest] = args;
  const parsed = parseFlags(rest);
  const json = wantsJson(parsed);

  try {
    if (subcommand === "publish") {
      const pathToken = Object.prototype.hasOwnProperty.call(parsed.options, "path-token")
        ? parsed.options["path-token"]
        : undefined;
      const file = resolvePathArgument({
        positionalPath: parsed.positionals[0],
        pathToken
      });
      const slug = optionValue(parsed, "slug") || "goal";
      const result = await publishGoalProgress({ file, slug, dataDir });
      if (json) {
        console.log(JSON.stringify({ ok: true, ...result }));
      } else {
        console.log(`${result.started ? "Goal page live" : "Goal page updated"}: ${result.url}`);
        console.log(
          result.expiresAt
            ? `Expires: ${new Date(result.expiresAt).toISOString()}`
            : "Expires: never"
        );
        if (result.recreated) {
          console.log("(The previous link was gone, so a new URL was created.)");
        }
      }
      return;
    }

    if (subcommand === "status") {
      const { goal: g } = await getGoalStatus({ dataDir });
      if (json) {
        console.log(JSON.stringify({ ok: true, goal: g || null }));
      } else if (g?.url) {
        console.log(`Goal page: ${g.url}`);
        console.log(`Source: ${g.file || "(unknown)"}`);
      } else {
        console.log("No goal page. Run `pagecast goal publish <file>`.");
      }
      return;
    }

    if (subcommand === "stop") {
      const result = await stopGoalProgress({ dataDir });
      if (json) {
        console.log(JSON.stringify({ ok: true, ...result }));
      } else {
        console.log(result.stopped ? "Goal page taken offline." : "No goal page to stop.");
      }
      return;
    }

    console.error(`Unknown goal command: ${subcommand || ""}\n`);
    usage();
    process.exit(1);
  } catch (error) {
    printError(error, json);
  }
}

async function telemetry(args) {
  const [subcommand, ...rest] = args;
  const parsed = parseFlags(rest);
  const json = wantsJson(parsed);
  const isStatus = !subcommand || subcommand === "status";
  const isMutation = subcommand === "enable" || subcommand === "disable";
  if (!isStatus && !isMutation) {
    console.error(`Unknown telemetry command: ${subcommand}\n`);
    usage();
    process.exitCode = 1;
    return;
  }

  const command = isStatus ? "telemetry_status" : "telemetry_set";
  const payload = isStatus ? {} : { enabled: subcommand === "enable" };
  let result = await tryInvokeLiveCommand(dataDir, command, payload);
  if (result === null) {
    const lease = new WorkspaceLease(dataDir);
    await lease.acquire({ capability: randomBytes(32).toString("base64url") });
    try {
      const store = createConfigStore({ dataDir });
      await store.init();
      if (isMutation) {
        await store.setTelemetry(payload.enabled, { notified: true });
      }
      result = { configEnabled: store.get().telemetry };
    } finally {
      await lease.release();
    }
  }

  const configEnabled = result.configEnabled;
  const { enabled, reason } = resolveTelemetry({ configEnabled, env: process.env });
  if (isStatus) {
    if (json) {
      console.log(JSON.stringify({ ok: true, telemetry: { enabled, reason, configEnabled } }));
    } else {
      console.log(`Telemetry: ${enabled ? "enabled" : "disabled"} (${reason})`);
      console.log(
        "Toggle with `pagecast telemetry enable|disable`, or set PAGECAST_TELEMETRY=0 / DO_NOT_TRACK=1."
      );
    }
    return;
  }

  if (json) {
    console.log(JSON.stringify({ ok: true, telemetry: { configEnabled, enabled, reason } }));
  } else {
    console.log(`Telemetry preference saved: ${configEnabled ? "enabled" : "disabled"}.`);
    if (enabled !== configEnabled) {
      console.log(
        `Effective state: ${enabled ? "enabled" : "disabled"} (${reason} overrides the saved preference).`
      );
    }
  }
}

function usage() {
  console.log(
    [
      "Usage:",
      "  pagecast [serve] [--no-open] [--host <host>] [--port 4173] [--public-port 4174]",
      "                                                        Start the local app and open the admin UI",
      "  pagecast open                                        Open the local app, starting it in the background if needed",
      "  pagecast background start|stop|status                Keep the local app running without a terminal tab",
      "  pagecast background service install|uninstall|status Keep Pagecast running after login/restart (macOS)",
      "  pagecast setup-local-url [--yes]                     Use http://pagecast.localhost and install the login service (macOS)",
      "  pagecast local-url install|remove|status [--yes]     Manage the no-port local URL redirect (macOS)",
      "  pagecast publish <path> [--backend pages|workers] [--context-id <id>] [--new-link|--update <publication>] [--non-interactive] [--json]",
      "                                                        Publish an HTML/Markdown snapshot",
      "  pagecast publish --path-token <token> [publish options]   Publish an opaque hook-selected path",
      "  pagecast publish site <dir> --project <name> [--json] Deploy a static folder to Pages",
      "  pagecast pages setup [--project <name>] [--json]      Connect and prepare Cloudflare Pages",
      "  pagecast pages status [--json]                        Show Cloudflare Pages configuration",
      "  pagecast pages projects list [--json]                 List Cloudflare Pages projects",
      "  pagecast pages domain add <domain> [--json]           Point your own domain at published links",
      "  pagecast pages domain status [--json]                 Show custom domain and DNS setup",
      "  pagecast pages domain remove [<domain>] [--json]      Detach the custom domain",
      "  pagecast pages deploy <dir> --project <name> [--json] Deploy a static folder to Pages",
      "  pagecast pages deployments list [--json]              List Cloudflare Pages deployment snapshots",
      "  pagecast pages deployments delete <id> [--force] [--json]  Remove one deployment snapshot",
      "  pagecast pages deployments prune --keep <N> [--yes] [--json]  Keep the N newest, remove the rest",
      "  pagecast workers connect --origin <https://...> --owner <id> --token <token> [--json]",
      "  pagecast workers status|disconnect [--json]             Inspect or remove the Worker connection",
      "  pagecast workers versions <publication-token> [--json]   List immutable Worker versions",
      "  pagecast workers rollback <publication-token> <version-id> [--json]",
      "  pagecast workers migrate <pages-publication-token> [--password <new-password>] [--json]",
      "  pagecast feedback setup [--account <id>] [--json]     Set up reactions + view analytics",
      "  pagecast feedback status [--json]                     Show feedback configuration",
      "  pagecast goal publish <file>|--path-token <token> [--slug goal] [--json]",
      "                                                        Publish/update a live goal-progress page",
      "  pagecast goal status [--json]                         Show the current goal page",
      "  pagecast goal stop [--json]                           Take the goal page offline",
      "  pagecast mcp [stdio] [--data-dir <dir>]                Run a local stdio MCP server",
      "  pagecast telemetry status [--json]                    Show anonymous-usage-telemetry state",
      "  pagecast telemetry enable|disable                     Turn anonymous usage telemetry on/off",
      "  pagecast --help                                       Show this help"
    ].join("\n")
  );
}

async function run() {
  const argv = process.argv.slice(2);
  const [command, ...rest] = argv;

  if (command === "--help" || command === "-h" || command === "help") {
    usage();
    return;
  }

  homeInitialization = await initializeCliHome();
  if (homeInitialization?.legacyStagingError) {
    process.stderr.write(`Warning: ${homeInitialization.legacyStagingError}\n`);
  }

  // The telemetry command manages its own state; don't emit an event for it
  // (avoids phoning home on the very command used to opt out).
  if (command === "telemetry") {
    await telemetry(rest);
    return;
  }

  // MCP uses stdout as a protocol stream, so start it before any telemetry setup
  // or user-facing output that could corrupt JSON-RPC framing.
  if (command === "mcp") {
    await mcp(rest);
    return;
  }

  // Anonymous, opt-out usage event for every other command. Fire-and-forget:
  // never awaited, never throws, bounded by the reporter's own timeout.
  const reporter = await setupTelemetry();
  reporter.record(classifyCommand(argv)).catch(() => {});

  if (command === "publish") {
    await publish(rest);
    return;
  }

  if (command === "pages") {
    await pages(rest);
    return;
  }

  if (command === "workers") {
    await workers(rest);
    return;
  }

  if (command === "feedback") {
    await feedback(rest);
    return;
  }

  if (command === "goal") {
    await goal(rest);
    return;
  }

  if (command === "background") {
    await background(rest);
    return;
  }

  if (command === "local-url") {
    await localUrl(rest);
    return;
  }

  if (command === "setup-local-url") {
    await setupLocalUrl(rest);
    return;
  }

  if (command === "open") {
    await openLocalDashboard();
    return;
  }

  if (!command || command === "serve") {
    await serve(rest);
    return;
  }

  console.error(`Unknown command: ${command}\n`);
  usage();
  process.exit(1);
}

function isDirectInvocation() {
  if (!process.argv[1]) return false;
  try {
    // npm's POSIX bin is a symlink. Compare the real target so normal
    // `npx pagecast` execution is direct, while importing cli.js stays inert.
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return import.meta.url === pathToFileURL(process.argv[1]).href;
  }
}

if (isDirectInvocation()) {
  run().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}
