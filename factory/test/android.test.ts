import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { androidEnv, devicesIn, phoneProblem } from "../src/android.ts";

test("connected phones are read from adb, ignoring its other lines", () => {
  const output = "* daemon started successfully\nList of devices attached\nR58N\tdevice\nemulator-5554\toffline\n\n";
  assert.deepEqual(devicesIn(output), [{ serial: "R58N", state: "device" }, { serial: "emulator-5554", state: "offline" }]);
});

test("the owner is told what to do until exactly one phone is ready", () => {
  assert.match(phoneProblem([]) ?? "", /Connect your Android phone/);
  assert.match(phoneProblem([{ serial: "A", state: "unauthorized" }]) ?? "", /accept the USB debugging prompt/);
  assert.match(phoneProblem([{ serial: "A", state: "offline" }]) ?? "", /offline/);
  assert.match(phoneProblem([{ serial: "A", state: "device" }, { serial: "B", state: "device" }]) ?? "", /only one/);
  assert.equal(phoneProblem([{ serial: "A", state: "device" }]), undefined);
});

test("Java and the Android tools the owner chose are used", () => {
  const home = mkdtempSync(join(tmpdir(), "factory-android-"));
  mkdirSync(join(home, "bin"));
  mkdirSync(join(home, "licenses"));
  writeFileSync(join(home, "bin/java"), "");
  const env = androidEnv({ JAVA_HOME: home, ANDROID_HOME: home, PATH: "/bin" });
  assert.deepEqual(env, { PATH: `${home}/bin:${home}/platform-tools:/bin`, JAVA_HOME: home, ANDROID_HOME: home });
});
