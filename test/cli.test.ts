import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const temporaryProjects: string[] = [];

afterEach(() => {
  const safeRoot = resolve(tmpdir());
  for (const directory of temporaryProjects.splice(0)) {
    const resolvedDirectory = resolve(directory);
    assert.ok(resolvedDirectory.startsWith(safeRoot), "Refusing to remove a non-temporary path");
    rmSync(resolvedDirectory, { recursive: true, force: true });
  }
});

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "shipproof-cli-test-"));
  temporaryProjects.push(root);

  for (const [path, content] of Object.entries(files)) {
    const absolute = join(root, path);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
  }

  return root;
}

const longReadme = `# Demo project\n\n${"A useful explanation of installation, usage, design decisions, limitations, and contribution paths. ".repeat(6)}`;

function readyProject(): string {
  return project({
    "package.json": JSON.stringify({
      name: "ready-project",
      description: "A complete project used to verify ShipProof.",
      license: "MIT",
      repository: "https://github.com/example/ready-project",
      scripts: { test: "node --test", lint: "tsc --noEmit", build: "tsc" },
    }),
    "README.md": longReadme,
    LICENSE: "MIT",
    ".gitignore": "node_modules/\n.env\n",
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "CONTRIBUTING.md": "Contributions are welcome.",
    "CODE_OF_CONDUCT.md": "Be respectful.",
    "SECURITY.md": "Report vulnerabilities privately.",
    ".github/workflows/ci.yml": "name: CI\n",
    "src/index.ts": "export const answer = 42;\n",
  });
}

function sparseProject(): string {
  return project({
    "package.json": JSON.stringify({ name: "sparse-project", scripts: {} }),
  });
}

function runCli(arguments_: string[]) {
  return spawnSync(process.execPath, [cliPath, ...arguments_], { encoding: "utf8" });
}

test("exits 0 when the score meets the configured --min-score", () => {
  const root = readyProject();

  const result = runCli([root, "--min-score", "90"]);

  assert.equal(result.status, 0);
});

test("exits 1 when the score is below the configured --min-score", () => {
  const root = sparseProject();

  const result = runCli([root, "--min-score", "80"]);

  assert.equal(result.status, 1);
});

test("preserves current blocking-issue behavior when --min-score is omitted", () => {
  const root = readyProject();

  const result = runCli([root]);

  assert.equal(result.status, 0);
});

test("--no-fail stays authoritative even when the score is below --min-score", () => {
  const root = sparseProject();

  const result = runCli([root, "--min-score", "80", "--no-fail"]);

  assert.equal(result.status, 0);
});

test("exits 2 with a clear message for missing, non-numeric, or out-of-range --min-score values", () => {
  const root = readyProject();

  const missingValue = runCli([root, "--min-score"]);
  assert.equal(missingValue.status, 2);
  assert.match(missingValue.stderr, /--min-score/);

  const nonNumeric = runCli([root, "--min-score", "abc"]);
  assert.equal(nonNumeric.status, 2);
  assert.match(nonNumeric.stderr, /--min-score/);

  const outOfRange = runCli([root, "--min-score", "150"]);
  assert.equal(outOfRange.status, 2);
  assert.match(outOfRange.stderr, /--min-score/);

  const negative = runCli([root, "--min-score", "-1"]);
  assert.equal(negative.status, 2);
  assert.match(negative.stderr, /--min-score/);
});