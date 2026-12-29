import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { renderJson, renderText } from "../src/report.ts";
import { renderSarif } from "../src/sarif.ts";
import type { Finding } from "../src/scan.ts";

const finding = (change: Partial<Finding> = {}): Finding => ({
  rule: "length-check",
  level: "error",
  file: "src/a b.ts",
  line: 3,
  column: 5,
  text: "if (sha.length === 40) {",
  ...change,
});

describe("renderText", () => {
  it("says so when there is nothing to report", () => {
    assert.equal(
      renderText({ files: 1, findings: [] }, false),
      "✓ No 40-character id assumptions found, 1 file scanned\n",
    );
  });

  it("groups findings by file and explains each rule once", () => {
    const findings = [
      finding(),
      finding({ line: 9, level: "warning" }),
      finding({ file: "z.sql", rule: "fixed-width", text: "sha CHAR(40)" }),
    ];
    assert.equal(
      renderText({ files: 4, findings }, false),
      [
        "src/a b.ts",
        " ✗ 3:5     length-check  if (sha.length === 40) {",
        " ! 9:5     length-check  if (sha.length === 40) {",
        "",
        "z.sql",
        " ✗ 3:5     fixed-width   sha CHAR(40)",
        "",
        "How to fix",
        "   length-check  Accept 40 and 64, or ask Git: git rev-parse --show-object-format.",
        "   fixed-width   Widen it to at least 64 characters (65 for a C string).",
        "",
        "2 errors, 1 warning, 4 files scanned",
        "",
      ].join("\n"),
    );
  });

  it("does not pass control characters on to the terminal", () => {
    const text = "sha\u001b[31m\u0007 \u202e";
    const output = renderText(
      { files: 1, findings: [finding({ text })] },
      false,
    );
    assert.doesNotMatch(output, /(?!\n)\p{C}/u);
  });

  it("shortens long lines", () => {
    const text = `sha ${"x".repeat(200)}`;
    const output = renderText(
      { files: 1, findings: [finding({ text })] },
      false,
    );
    assert.match(output, /x\.\.\.\n/);
  });
});

describe("renderJson", () => {
  it("adds a summary and the advice of each rule", () => {
    const report = JSON.parse(
      renderJson({ files: 2, findings: [finding({ level: "warning" })] }),
    );
    assert.deepEqual(report.summary, { files: 2, errors: 0, warnings: 1 });
    assert.equal(report.version, 1);
    assert.equal(report.findings[0].line, 3);
    assert.match(report.findings[0].fix, /40 and 64/);
  });
});

describe("renderSarif", () => {
  it("describes the tool and points results at its rules", () => {
    const { version, runs } = JSON.parse(renderSarif([finding()], "1.0.0"));
    assert.equal(version, "2.1.0");
    const [{ tool, results }] = runs;
    const [result] = results;
    assert.equal(tool.driver.version, "1.0.0");
    assert.equal(tool.driver.rules[result.ruleIndex].id, result.ruleId);
    assert.equal(result.level, "error");
    assert.deepEqual(result.locations[0].physicalLocation, {
      artifactLocation: { uri: "src/a%20b.ts", uriBaseId: "%SRCROOT%" },
      region: { startLine: 3, startColumn: 5 },
    });
  });

  it("keeps fingerprints stable when lines move, and distinct for equal lines", () => {
    const prints = (findings: Finding[]): string[] =>
      JSON.parse(renderSarif(findings, "1.0.0")).runs[0].results.map(
        (result: { partialFingerprints: Record<string, string> }) =>
          result.partialFingerprints["oidlint/v1"],
      );
    const [first, second] = prints([finding(), finding({ line: 20 })]);
    assert.notEqual(first, second);
    assert.deepEqual(prints([finding({ line: 99 })]), [first]);
  });

  it("uses a file URI for a path outside the working directory", () => {
    const file = resolve("/elsewhere/a.ts").replaceAll("\\", "/");
    const { runs } = JSON.parse(renderSarif([finding({ file })], "1.0.0"));
    const { uri } =
      runs[0].results[0].locations[0].physicalLocation.artifactLocation;
    assert.match(uri, /^file:\/\/\/.*elsewhere\/a\.ts$/);
  });
});
