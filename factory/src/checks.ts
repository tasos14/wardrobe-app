import { basename } from "node:path";
import type { CheckTime, Config, RunCommand } from "./types.ts";

const isEnvFile = (path: string): boolean => /^\.env(\..+)?$/.test(basename(path)) && !/\.(example|sample|template)$/.test(path);
const isKeyFile = (path: string): boolean => /\.(pem|p12|p8|jks|keystore)$/.test(path);

export function pathProblem(config: Config, changed: string[]): string | undefined {
  const guarded = changed.filter((path) => config.protectedPaths.some((rule) => (rule.endsWith("/") ? path.startsWith(rule) : path === rule)));
  if (guarded.length > 0) return `These protected paths were changed; restore them: ${guarded.join(", ")}`;
  const secret = changed.filter((path) => isEnvFile(path) || isKeyFile(path));
  if (secret.length > 0) return `These files may hold secrets; remove them and ignore them in git: ${secret.join(", ")}`;
  const modules = changed.filter((path) => path.split("/").includes("node_modules"));
  if (modules.length > 0) return "node_modules is not ignored by git; add it to .gitignore.";
  return undefined;
}

export async function gateProblem(config: Config, run: RunCommand, cwd: string, say: (text: string) => void, times: CheckTime[] = []): Promise<string | undefined> {
  for (const command of config.gate) {
    say(`check: ${command}`);
    const started = performance.now();
    const result = await run(command, cwd, config.gateMinutes);
    times.push({ command, seconds: (performance.now() - started) / 1000 });
    if (result.code !== 0) return `\`${command}\` failed with exit code ${result.code}:\n\n\`\`\`\n${result.output.trim().slice(-6000)}\n\`\`\``;
  }
  return undefined;
}
