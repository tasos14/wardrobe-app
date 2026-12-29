import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const BREW = existsSync("/opt/homebrew") ? "/opt/homebrew" : "/usr/local";
export const BREW_SDK = join(BREW, "share/android-commandlinetools");

export const COPY = / \(\d+\)(?=\._adb)/;

export type Device = { serial: string; state: string };

export function findJava(source: NodeJS.ProcessEnv = process.env): string | undefined {
  const known = [source.JAVA_HOME, join(BREW, "opt/openjdk@17/libexec/openjdk.jdk/Contents/Home")];
  const found = known.find((home) => home && existsSync(join(home, "bin/java")));
  if (found) return found;
  const system = spawnSync("/usr/libexec/java_home", ["-F", "-v", "17"], { encoding: "utf8" });
  return system.status === 0 ? system.stdout.trim() : undefined;
}

export function findSdk(source: NodeJS.ProcessEnv = process.env): string | undefined {
  return [source.ANDROID_HOME, join(homedir(), "Library/Android/sdk"), BREW_SDK].find((home) => home && existsSync(join(home, "licenses")));
}

export function androidEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const java = findJava(source);
  const sdk = findSdk(source);
  const folders = [java && join(java, "bin"), sdk && join(sdk, "platform-tools"), source.PATH].filter(Boolean);
  return { PATH: folders.join(delimiter), ...(java ? { JAVA_HOME: java } : {}), ...(sdk ? { ANDROID_HOME: sdk } : {}) };
}

export function devicesIn(output: string): Device[] {
  const devices = output.split("\n").flatMap((line) => {
    const [, serial, state] = /^([^\t]+)\t(\S+)/.exec(line) ?? [];
    return serial && state ? [{ serial, state }] : [];
  });
  return devices.filter(({ serial }) => !COPY.test(serial) || !devices.some((other) => other.serial === serial.replace(COPY, "")));
}

export function phoneProblem(devices: Device[]): string | undefined {
  if (devices.length === 0) return "Connect your Android phone by USB, with USB debugging turned on.";
  if (devices.length > 1) return `Leave only one phone or emulator connected. Found: ${devices.map((device) => device.serial).join(", ")}`;
  if (devices[0].state === "unauthorized") return "Unlock the phone and accept the USB debugging prompt.";
  if (devices[0].state !== "device") return `The phone is ${devices[0].state}. Reconnect it.`;
  return undefined;
}
