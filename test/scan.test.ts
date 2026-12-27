import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scanSource } from "../src/scan.ts";
import { scan } from "./helpers.ts";

const LINE = "if (sha.length === 40) {}";

describe("scanSource", () => {
  it("reports position and trimmed text", () => {
    assert.deepEqual(scan(`\r\n  ${LINE}\r\n`, "a.js"), [
      {
        rule: "length-check",
        level: "error",
        file: "a.js",
        line: 2,
        column: 7,
        text: LINE,
      },
    ]);
  });

  it("honours oidlint-ignore on the line and the line before", () => {
    assert.equal(scan(`${LINE} // oidlint-ignore`, "a.js").length, 0);
    assert.equal(
      scan(`// oidlint-ignore: SHA-1 only\n${LINE}`, "a.js").length,
      0,
    );
    assert.equal(scan(`// oidlint-ignore\n\n${LINE}`, "a.js").length, 1);
  });

  it("skips disabled rules", () => {
    const options = {
      disabled: new Set(["length-check"] as const),
      includeTests: false,
    };
    assert.deepEqual(scanSource(LINE, "a.js", options), []);
  });

  it("reads scripts without an extension by their shebang", () => {
    const hook = `zero=${"0".repeat(40)}\n`;
    assert.equal(scan(`#!/bin/sh\n${hook}`, "hooks/pre-receive").length, 1);
    assert.equal(scan(hook, "hooks/pre-receive").length, 0);
    assert.equal(scan(hook, "notes.txt").length, 0);
  });

  it("leaves out Rust unit test modules unless tests are included", () => {
    const source = `const A: u8 = 1;\n#[cfg(test)]\nmod tests {\n    let oid = "0".repeat(40);\n}\n`;
    assert.equal(scan(source, "src/lib.rs").length, 0);
    assert.equal(scan(source, "src/lib.rs", true).length, 1);
  });

  it("skips very long lines", () => {
    assert.equal(scan(`${LINE}${" ".repeat(2000)};`, "a.js").length, 0);
  });

  it("stays fast on hostile input", () => {
    const lines = [
      "a.".repeat(900),
      "(".repeat(1900),
      "len(".repeat(480),
      "[0-9a-f]".repeat(240),
      '"0"'.repeat(600),
      "a = ".repeat(480),
      "x".repeat(1900),
    ].map((line) => `${line} 40 sha`);
    const source = Array.from({ length: 70 }, () => lines.join("\n")).join(
      "\n",
    );
    const start = performance.now();
    scan(source, "a.py");
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 15_000, `took ${Math.round(elapsed)} ms`);
  });
});
