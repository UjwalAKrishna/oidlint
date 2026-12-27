import { createHash } from "node:crypto";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { RULE_IDS, RULES } from "./rules.ts";
import type { Finding } from "./scan.ts";

const REPOSITORY = "https://github.com/UjwalAKrishna/oidlint";

function artifactLocation(file: string): { uri: string; uriBaseId?: string } {
  if (isAbsolute(file)) return { uri: pathToFileURL(file).href };
  return {
    uri: file.split("/").map(encodeURIComponent).join("/"),
    uriBaseId: "%SRCROOT%",
  };
}

/** Identifies a finding by its content, so that it survives lines being added above it. */
function fingerprints(findings: readonly Finding[]): string[] {
  const seen = new Map<string, number>();
  return findings.map(({ rule, file, text }) => {
    const key = `${rule}\0${file}\0${text}`;
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    return createHash("sha256")
      .update(`${key}\0${occurrence}`)
      .digest("hex")
      .slice(0, 32);
  });
}

/** Renders a SARIF 2.1.0 log, the format GitHub code scanning reads. */
export function renderSarif(
  findings: readonly Finding[],
  version: string,
): string {
  const identities = fingerprints(findings);
  const log = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "oidlint",
            version,
            informationUri: REPOSITORY,
            rules: RULE_IDS.map((id) => ({
              id,
              shortDescription: { text: RULES[id].summary },
              fullDescription: { text: RULES[id].problem },
              help: { text: RULES[id].fix },
              helpUri: `${REPOSITORY}#rules`,
              defaultConfiguration: { level: "error" },
            })),
          },
        },
        columnKind: "utf16CodeUnits",
        results: findings.map((finding, index) => ({
          ruleId: finding.rule,
          ruleIndex: RULE_IDS.indexOf(finding.rule),
          level: finding.level,
          message: {
            text: `${RULES[finding.rule].problem} ${RULES[finding.rule].fix}`,
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: artifactLocation(finding.file),
                region: {
                  startLine: finding.line,
                  startColumn: finding.column,
                },
              },
            },
          ],
          partialFingerprints: { "oidlint/v1": identities[index] },
        })),
      },
    ],
  };
  return `${JSON.stringify(log, null, 2)}\n`;
}
