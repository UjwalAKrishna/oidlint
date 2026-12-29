import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const ERROR_LINE = "if (sha.length === 40) {}\n";
const WARNING_LINE = "commits.push(line.slice(0, 40));\n";

let root = "";

function run(args: string[], input = "", env: Record<string, string> = {}) {
  const { NO_COLOR: _, FORCE_COLOR: __, ...inherited } = process.env;
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [CLI, ...args],
    { cwd: root, input, encoding: "utf8", env: { ...inherited, ...env } },
  );
  return { status, stdout, stderr };
}

const filesIn = (stdout: string): string[] => [
  ...new Set<string>(
    JSON.parse(stdout).findings.map(({ file }: { file: string }) => file),
  ),
];

before(() => {
  root = mkdtempSync(join(tmpdir(), "oidlint-cli-"));
  const files = {
    ".gitignore": "ignored/\n",
    "src/a.js": ERROR_LINE,
    "src/warn.js": WARNING_LINE,
    "src/clean.js": "if (sha.length === 40 || sha.length === 64) {}\n",
    "src/a.test.js": ERROR_LINE,
    "vendor/b.js": ERROR_LINE,
    "ignored/c.js": ERROR_LINE,
    "README.md": ERROR_LINE,
  };
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
});
after(() => rmSync(root, { recursive: true, force: true }));

describe("cli", () => {
  it("scans the working directory and exits 1 on errors", () => {
    const { status, stdout } = run(["--json"]);
    assert.equal(status, 1);
    assert.deepEqual(filesIn(stdout), ["src/a.js", "src/warn.js"]);
    assert.deepEqual(JSON.parse(stdout).summary, {
      files: 3,
      errors: 1,
      warnings: 1,
    });
  });

  it("exits 0 on warnings unless --strict is set", () => {
    assert.equal(run(["src/warn.js"]).status, 0);
    assert.equal(run(["src/warn.js", "--strict"]).status, 1);
  });

  it("scans a file named directly even if it is a test or vendored", () => {
    assert.equal(run(["src/a.test.js"]).status, 1);
    assert.equal(run(["vendor/b.js"]).status, 1);
  });

  it("includes tests on request", () => {
    const { stdout } = run(["src", "--include-tests", "--json"]);
    assert.ok(filesIn(stdout).includes("src/a.test.js"));
  });

  it("honours --ignore and --disable", () => {
    assert.equal(run(["--ignore", "src/a.js"]).status, 0);
    assert.equal(run(["--disable", "length-check"]).status, 0);
  });

  it("reads paths from standard input", () => {
    const { status, stdout } = run(
      ["--files-from", "-", "--json"],
      "src/clean.js\r\nsrc/a.js\n",
    );
    assert.equal(status, 1);
    assert.deepEqual(filesIn(stdout), ["src/a.js"]);
  });

  it("scans nothing when the list of paths is empty", () => {
    const { status, stdout } = run(["--files-from", "-"], "");
    assert.equal(status, 0);
    assert.match(stdout, /0 files scanned/);
  });

  it("prints SARIF", () => {
    const { status, stdout } = run(["--sarif"]);
    assert.equal(status, 1);
    assert.equal(JSON.parse(stdout).runs[0].results.length, 2);
  });

  it("colours only when asked to outside a terminal", () => {
    const colour = "\u001b[";
    assert.ok(!run([]).stdout.includes(colour));
    assert.ok(run([], "", { FORCE_COLOR: "1" }).stdout.includes(colour));
    const both = { FORCE_COLOR: "1", NO_COLOR: "1" };
    assert.ok(!run([], "", both).stdout.includes(colour));
    const flag = run(["--no-color"], "", { FORCE_COLOR: "1" });
    assert.ok(!flag.stdout.includes(colour));
  });

  it("exits 2 with a message on usage errors", () => {
    const cases: [string[], RegExp][] = [
      [["missing-dir"], /Path not found: missing-dir/],
      [["--nope"], /nope/],
      [["--disable", "nope"], /Unknown rule "nope"/],
      [["--json", "--sarif"], /cannot be used together/],
      [["--files-from", "missing.txt"], /missing\.txt/],
    ];
    for (const [args, message] of cases) {
      const { status, stdout, stderr } = run(args);
      assert.equal(status, 2, args.join(" "));
      assert.equal(stdout, "");
      assert.match(stderr, message);
    }
  });

  it("prints help and version", () => {
    assert.match(run(["--help"]).stdout, /^Usage: oidlint/);
    assert.match(run(["-v"]).stdout, /^\d+\.\d+\.\d+\n$/);
  });
});
