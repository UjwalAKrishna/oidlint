import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { discoverFiles, globToRegExp, readSource } from "../src/discover.ts";
import { isTest, isVendored, mayBeCode } from "../src/languages.ts";

describe("file selection", () => {
  it("recognises test files", () => {
    for (const file of [
      "test/a.js",
      "src/__tests__/a.ts",
      "src/a.test.ts",
      "pkg/a_test.go",
      "tests/unit/x.py",
      "pkg/test_x.py",
      "spec/a_spec.rb",
      "src/FooTest.java",
      "t/t-push.sh",
      "pkg/testdata/a.go",
    ]) {
      assert.ok(isTest(file), file);
    }
    for (const file of [
      "src/latest.ts",
      "src/contest/a.js",
      "src/attest.go",
      "src/testing.ts",
      "src/inspect.rb",
    ]) {
      assert.ok(!isTest(file), file);
    }
  });

  it("recognises vendored and generated files", () => {
    for (const file of [
      "vendor/a.go",
      "a/node_modules/b.js",
      "dist/index.js",
      "lib/a.min.js",
      "package-lock.json",
      "pnpm-lock.yaml",
    ]) {
      assert.ok(isVendored(file), file);
    }
    assert.ok(!isVendored("src/distance/a.js"));
    assert.ok(!isVendored("src/lock.ts"));
  });

  it("opens only files that may be code", () => {
    assert.ok(mayBeCode("a/b.SQL"));
    assert.ok(mayBeCode("hooks/update"));
    assert.ok(!mayBeCode("README.md"));
    assert.ok(!mayBeCode("a.png"));
  });

  it("compiles globs", () => {
    assert.ok(globToRegExp("docs/**").test("docs/a/b.js"));
    assert.ok(globToRegExp("*.sql").test("db/a.sql"));
    assert.ok(globToRegExp("src/*.js").test("src/a.js"));
    assert.ok(!globToRegExp("src/*.js").test("src/a/b.js"));
    assert.ok(globToRegExp("src").test("src/a/b.js"));
  });
});

describe("discovery outside a git work tree", () => {
  let root = "";
  before(async () => {
    root = await mkdtemp(join(tmpdir(), "oidlint-files-"));
    await mkdir(join(root, "src"));
    await mkdir(join(root, "node_modules"));
    await writeFile(join(root, "src", "a.js"), "a");
    await writeFile(join(root, "node_modules", "b.js"), "b");
    await writeFile(join(root, "bin.js"), Buffer.from([1, 0, 2]));
    await writeFile(join(root, "big.js"), "x".repeat(1024 * 1024 + 1));
  });
  after(() => rm(root, { recursive: true, force: true }));

  it("walks directories and skips dependencies", async () => {
    assert.deepEqual(await discoverFiles(root, ["big.js"]), [
      "bin.js",
      "src/a.js",
    ]);
  });

  it("returns null for files that are not worth reading", async () => {
    assert.equal(await readSource(join(root, "src", "a.js")), "a");
    for (const file of ["bin.js", "big.js", "missing.js", "src"]) {
      assert.equal(await readSource(join(root, file)), null, file);
    }
  });
});
