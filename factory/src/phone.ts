import { spawn, spawnSync, type StdioOptions } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { androidEnv, BREW_SDK, COPY, devicesIn, findJava, findSdk, phoneProblem } from "./android.ts";
import { mainFolder } from "./git.ts";
import { hostEnv, killGroup } from "./process.ts";
import type { Config } from "./types.ts";

const USAGE = `Usage: pnpm phone [issue]

  pnpm phone          open the app from this folder on your phone
  pnpm phone 5        open the app from the factory's work on issue 5
  pnpm phone setup    install Java and the Android tools, once

  --rebuild           build the Android app again even if nothing native changed`;

const API_PORT = 3000;
const APP_PORT = 8081;
const DATABASE_PORT = 54321;
const INTERRUPTED = 130;
const MAIL = "http://127.0.0.1:54324";

const root = fileURLToPath(new URL("../../", import.meta.url));
const config: Config = JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8"));
const work = resolve(mainFolder(root), config.workDir);
const environment: NodeJS.ProcessEnv = { ...hostEnv(), ...androidEnv() };

class Stop extends Error {}

type Installed = { fingerprint: string; updated: string };

const say = (text: string) => console.log(`\n▸ ${text}`);

function read(bin: string, args: string[], cwd = root): string | undefined {
  const result = spawnSync(bin, args, { cwd, env: environment, encoding: "utf8" });
  return result.status === 0 ? result.stdout : undefined;
}

function attempt(bin: string, args: string[], cwd: string, env = environment, stdio: StdioOptions = "inherit"): Promise<number> {
  return new Promise((done) => {
    const child = spawn(bin, args, { cwd, env, stdio });
    const stop = () => child.kill();
    process.on("exit", stop);
    const finish = (code: number) => {
      process.off("exit", stop);
      done(code);
    };
    child.on("error", () => finish(127));
    child.on("exit", (code) => finish(code ?? INTERRUPTED));
  });
}

async function must(bin: string, args: string[], cwd: string, problem: string, env = environment, stdio: StdioOptions = "inherit"): Promise<void> {
  if ((await attempt(bin, args, cwd, env, stdio)) !== 0) throw new Stop(problem);
}

async function waitFor(ready: () => boolean | Promise<boolean>, seconds: number, problem: string): Promise<void> {
  const end = Date.now() + seconds * 1000;
  while (!(await ready())) {
    if (Date.now() > end) throw new Stop(problem);
    await sleep(1000);
  }
}

function listening(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect(port, "127.0.0.1");
    socket.on("connect", () => done(true)).on("error", () => done(false));
    socket.on("connect", () => socket.destroy());
  });
}

async function setup(): Promise<void> {
  if (!read("brew", ["--version"])) throw new Stop("Install Homebrew first: https://brew.sh");
  if (!findJava()) {
    say("Installing Java 17");
    await must("brew", ["install", "openjdk@17"], root, "Java could not be installed.");
  }
  if (!findSdk()) {
    say("Installing the Android command-line tools");
    await must("brew", ["install", "--cask", "android-commandlinetools"], root, "The Android tools could not be installed.");
    say("Read Google's licences and answer y to accept them");
    const env = { ...environment, ...androidEnv() };
    const manager = join(BREW_SDK, "cmdline-tools/latest/bin/sdkmanager");
    await must(manager, [`--sdk_root=${BREW_SDK}`, "--licenses"], root, "The licences were not accepted.", env);
    await must(manager, [`--sdk_root=${BREW_SDK}`, "platform-tools"], root, "The Android platform tools could not be installed.", env);
  }
  if (!findJava() || !findSdk()) throw new Stop("Setup did not finish. Run it again and accept every licence.");
  say("Ready. Connect your phone and run: pnpm phone");
}

function folderFor(issue: string | undefined): string {
  if (!issue) return root;
  if (!/^\d+$/.test(issue)) throw new Stop(USAGE);
  const folder = join(work, `issue-${issue}`);
  if (!existsSync(folder)) throw new Stop(`The factory has no local work for issue ${issue}. If it is merged, update main and run: pnpm phone`);
  return folder;
}

async function waitForPhone(): Promise<string> {
  let shown: string | undefined;
  const list = () => devicesIn(read("adb", ["devices"]) ?? "");
  await waitFor(() => {
    const problem = phoneProblem(list());
    if (problem && problem !== shown) say(problem);
    shown = problem;
    return !problem;
  }, 180, "No phone was ready within 3 minutes.");
  return list()[0].serial;
}

async function startDatabase(folder: string): Promise<string> {
  if (read("docker", ["info"]) === undefined) {
    say("Starting Docker");
    read("open", ["-a", "Docker"]);
    await waitFor(() => read("docker", ["info"]) !== undefined, 120, "Docker did not start. Open Docker Desktop and try again.");
  }
  say("Starting the database");
  const supabase = join(folder, "node_modules/.bin/supabase");
  const onlyErrors: StdioOptions = ["ignore", "ignore", "inherit"];
  await must(supabase, ["start"], folder, "The database did not start.", environment, onlyErrors);
  await must(
    supabase, ["migration", "up"], folder,
    `The local database does not match this version of the app, probably because you tested another issue. To delete ALL local test data and start clean, run: cd ${folder} && pnpm db:reset`,
    environment, onlyErrors,
  );
  const { PUBLISHABLE_KEY: key } = JSON.parse(read(supabase, ["status", "-o", "json"], folder) ?? "{}");
  if (!key) throw new Stop("The local database did not report its public key.");
  return key;
}

async function startApi(folder: string): Promise<void> {
  say("Starting the API");
  mkdirSync(join(work, "runs"), { recursive: true });
  const log = join(work, "runs", "phone-api.log");
  const output = openSync(log, "w");
  const env = {
    ...environment, HOST: "127.0.0.1", PORT: String(API_PORT), SUPABASE_URL: `http://127.0.0.1:${DATABASE_PORT}`,
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
  const api = spawn("pnpm", ["api"], { cwd: folder, env, detached: true, stdio: ["ignore", output, output] });
  api.on("error", () => undefined);
  process.on("exit", () => api.pid && killGroup(api.pid));
  const healthy = () => fetch(`http://127.0.0.1:${API_PORT}/health`).then((response) => response.ok, () => false);
  await waitFor(healthy, 30, `The API did not start. See ${log}`);
  console.log(`Running. Its log: ${log}`);
}

function expo(app: string, args: string[]): string[] {
  const manifest = createRequire(join(app, "package.json")).resolve("expo/package.json");
  return [join(dirname(manifest), "bin/cli"), ...args];
}

async function fingerprintOf(app: string): Promise<string> {
  const fromExpo = createRequire(createRequire(join(app, "package.json")).resolve("expo/package.json"));
  const { hash } = await fromExpo("@expo/fingerprint").createFingerprintAsync(app, { platforms: ["android"] });
  return hash;
}

function lastUpdate(serial: string, id: string): string {
  const details = read("adb", ["-s", serial, "shell", "dumpsys", "package", id]) ?? "";
  return /lastUpdateTime=(.+)/.exec(details)?.[1].trim() ?? "";
}

type Build = { id: string; fingerprint: string; needed: boolean };

const RECORD = join(work, "phone.json");
const nameOf = (serial: string): string => serial.replace(COPY, "");
const installed = (): Record<string, Installed> => (existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")) : {});

async function planBuild(app: string, serial: string, rebuild: boolean): Promise<Build> {
  const id: string = JSON.parse(readFileSync(join(app, "app.json"), "utf8")).expo.android.package;
  const fingerprint = await fingerprintOf(app);
  const updated = lastUpdate(serial, id);
  const known = installed()[nameOf(serial)];
  const needed = rebuild || !updated || known?.fingerprint !== fingerprint || known.updated !== updated;
  if (needed && (!findJava() || !findSdk())) throw new Stop("Building the app needs Java and the Android tools. Run this once: pnpm phone setup");
  return { id, fingerprint, needed };
}

async function installApp(app: string, serial: string, env: NodeJS.ProcessEnv, build: Build): Promise<void> {
  say("Building and installing the app. The first build takes several minutes");
  await must(process.execPath, expo(app, ["prebuild", "--platform", "android", "--no-install"]), app, "The Android project could not be generated.", env);
  await must(process.execPath, expo(app, ["run:android", "--no-bundler"]), app, "The Android build failed. The error is above.", env);
  mkdirSync(work, { recursive: true });
  writeFileSync(RECORD, JSON.stringify({ ...installed(), [nameOf(serial)]: { fingerprint: build.fingerprint, updated: lastUpdate(serial, build.id) } }, null, 2));
}

async function open(issue: string | undefined, rebuild: boolean): Promise<void> {
  const folder = folderFor(issue);
  const app = join(folder, "apps/mobile");
  for (const port of [API_PORT, APP_PORT]) {
    if (await listening(port)) throw new Stop(`Port ${port} is in use, probably by another copy of the app or API. Stop it first. To see it, run: lsof -i :${port}`);
  }
  say(`Testing ${issue ? `issue ${issue}` : "this folder"}: ${folder}`);
  const serial = await waitForPhone();
  say("Installing packages");
  await must("pnpm", ["install", "--frozen-lockfile"], folder, "The packages could not be installed.");
  const build = await planBuild(app, serial, rebuild);
  const key = await startDatabase(folder);
  await startApi(folder);

  const env: NodeJS.ProcessEnv = {
    ...environment, EXPO_PUBLIC_API_URL: `http://localhost:${API_PORT}`,
    EXPO_PUBLIC_SUPABASE_URL: `http://localhost:${DATABASE_PORT}`, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  };
  const forward = () => [API_PORT, APP_PORT, DATABASE_PORT].map((port) => attempt("adb", ["-s", serial, "reverse", `tcp:${port}`, `tcp:${port}`], root, environment, "ignore"));
  if ((await Promise.all(forward())).some((code) => code !== 0)) throw new Stop("The phone could not be connected to this computer. Reconnect it and try again.");
  if (build.needed) await installApp(app, serial, env, build);
  else say("The app on your phone is up to date, so no build is needed");
  setInterval(forward, 5000).unref();

  say(`Opening the app. Sign in with any made-up email address; the code appears at ${MAIL}`);
  console.log("Edits to the app appear on the phone as you save. Press Ctrl+C to stop.\n");
  const code = await attempt(process.execPath, expo(app, ["start", "--dev-client", "--localhost", "--android"]), app, env);
  if (code !== 0 && code !== INTERRUPTED) throw new Stop("The app server stopped with an error. It is shown above.");
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { rebuild: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
process.on("SIGINT", () => undefined);
process.once("SIGTERM", () => process.exit(143)).once("SIGHUP", () => process.exit(129));

try {
  if (values.help) console.log(USAGE);
  else if (positionals[0] === "setup") await setup();
  else await open(positionals[0], values.rebuild ?? false);
  process.exit(0);
} catch (error) {
  console.error(`\n${error instanceof Stop ? error.message : error instanceof Error ? error.stack : error}`);
  process.exit(1);
}
