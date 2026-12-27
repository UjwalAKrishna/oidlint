import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { verdicts } from "./helpers.ts";

type Case = readonly [source: string, file?: string];

function reports(rule: string, level: string, cases: readonly Case[]): void {
  for (const [source, file] of cases) {
    it(`${level}: ${file ?? "app.ts"}: ${source}`, () => {
      assert.deepEqual(verdicts(source, file), [`${level} ${rule}`]);
    });
  }
}

function ignores(cases: readonly Case[]): void {
  for (const [source, file] of cases) {
    it(`nothing: ${file ?? "app.ts"}: ${source}`, () => {
      assert.deepEqual(verdicts(source, file), []);
    });
  }
}

const zeros = "0".repeat(40);

describe("hex-regex", () => {
  reports("hex-regex", "error", [
    ["const SHA_RE = /^[0-9a-f]{40}$/;"],
    ["if (/^[a-f0-9]{7,40}$/i.test(commit)) {"],
    ["const m = line.match(/^commit ([\\da-f]{40})/);"],
    ['const re = new RegExp("^[0-9a-f]{40}$").test(headRef);'],
    ['SHA = re.compile(r"\\b[0-9a-f]{40}\\b")', "app.py"],
    ['var shaRegex = regexp.MustCompile("^[0-9A-Fa-f]{40}$")', "a.go"],
    ["return unless sha.match?(/\\A\\h{40}\\z/)", "a.rb"],
    ["if (preg_match('/^[[:xdigit:]]{40}$/', $sha)) {", "a.php"],
    ["git log | grep -E '^[0-9a-f]{40}'", "a.sh"],
    ["git log | grep '^[0-9a-f]\\{40\\}'", "a.sh"],
    ["/^[a-z0-9]{40}\\sHEAD@{(.*)}/"],
    ["const nullSha = /^0{40}$/;"],
  ]);
  reports("hex-regex", "warning", [
    [
      "function isCommitSha(value) {\n  return /^[0-9a-f]{40}$/.test(value);\n}",
    ],
    ["return /^[0-9a-f]{40}$/.test(value);", "src/git/parse.ts"],
  ]);
  ignores([
    // The same shape, but nothing says that it is a Git id.
    ["const re = /^[0-9a-f]{40}$/;"],
    ["if (/^(0x)?[0-9a-f]{40}$/i.test(data)) {"],
    ["const ADDRESS = /^0x[a-fA-F0-9]{40}$/;", "src/git/x.ts"],
    ["const checksum = /^[0-9a-f]{40}$/;"],
    ["const GITHUB_TOKEN = /^[0-9a-f]{40}$/;"],
    ["const fingerprint = /^[0-9A-F]{40}$/;", "src/git/sign.ts"],
    // Both lengths are handled.
    ["const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;"],
    ["const SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;"],
    ["const SHA = /^[0-9a-f]{40,64}$/;"],
    ["const SHA = /^[0-9a-f]{40,}$/;"],
    ["const SHA1 = /^[0-9a-f]{40}$/;\nconst SHA_NEW = /^[0-9a-f]{64}$/;"],
    // Another length, or not hex.
    ["const SHA = /^[0-9a-f]{64}$/;"],
    ["const SHORT_SHA = /^[0-9a-f]{7}$/;"],
    ["const commitTitle = /^.{40}$/;"],
    ["// a commit sha is [0-9a-f]{40}"],
  ]);
});

describe("length-check", () => {
  reports("length-check", "error", [
    ["if (sha.length === 40) {"],
    ["if (commit.sha.trim().length !== 40) {"],
    ["if (40 !== commitHash.length) {"],
    ["if (rev.length > 40) {"],
    ["if len(commit_sha) != 40:", "a.py"],
    ["if len(oid) != 40 {", "a.go"],
    ["if oid.len() == 40 {", "a.rs"],
    ["if (strlen($commitHash) == 40) {", "a.php"],
    [`if [ "\${#sha}" -ne 40 ]; then`, "a.sh"],
    ["SELECT * FROM builds WHERE LENGTH(commit_sha) = 40;", "a.sql"],
    ["const schema = { sha: z.string().length(40) };"],
    ["  commitSha: { type: String, maxLength: 40 },"],
    ["validates :commit_sha, length: { is: 40 }", "a.rb"],
    ["const SHA_LENGTH = 40;"],
    ["#define GIT_SHA_LEN 40", "a.h"],
    ["pub const OID_HEX_LEN: usize = 40;", "a.rs"],
    ["MAX_GIT_SHA_LENGTH = 40", "a.rb"],
    ["expect(sha).toHaveLength(40);"],
    ["assertEqual(len(commit.hexsha), 40)", "a.py"],
  ]);
  reports("length-check", "warning", [
    ["// the commit to build\nif (hash.length === 40) {"],
    [
      '{\n  "sha": {\n    "type": "string",\n    "maxLength": 40\n  }\n}',
      "s.json",
    ],
  ]);
  ignores([
    ["if (commit.message.length > 40) {"],
    ["if (commits.length === 40) {"],
    ["if (shaList.length === 40) {"],
    ["if (title.length === 40) {"],
    ["if (hash.length === 40) {"],
    ["if (sha.length >= 40) {"],
    ["if (sha.length < 40) {"],
    ["if (sha.length === 40 || sha.length === 64) {"],
    ["if len(sha) in (40, 64):", "a.py"],
    ["if (sha.length === 400) {"],
    ["if (checksumSha.length === 40) {"],
    ["const maxLength = 40;"],
    ["const CONTEXT_LENGTH = 40;", "src/git/diff.ts"],
    ["const SHA1_HEX_SIZE = 40;\n\n\n\n\n\nconst SHA256_HEX_SIZE = 64;"],
  ]);
});

describe("fixed-width", () => {
  reports("fixed-width", "error", [
    ["  commit_sha CHAR(40) NOT NULL,", "a.sql"],
    ["  `commitIdentifier` varchar(40) DEFAULT NULL,", "a.sql"],
    ["  head_sha character varying(40),", "a.sql"],
    ["    sha = Column(String(40), nullable=False)", "a.py"],
    ["    commit_id = models.CharField(max_length=40)", "a.py"],
    ["  t.string :commit_sha, limit: 40", "schema.rb"],
    ["  sha String @db.VarChar(40)", "schema.prisma"],
    ['  sha: varchar("sha", { length: 40 }).notNull(),'],
    ['\tCommitID string `xorm:"VARCHAR(40)"`', "a.go"],
    ["    char oid[41];", "a.c"],
    ["    char sha[40 + 1];", "a.c"],
    ["\toid [40]byte", "a.go"],
  ]);
  reports("fixed-width", "warning", [
    ["CREATE TABLE commits (\n  hash CHAR(40) PRIMARY KEY\n);", "a.sql"],
    [
      'create_table "commits" do |t|\n  t.string "hash", limit: 40\nend',
      "schema.rb",
    ],
    ["  commit_sha CHAR(40) NOT NULL,", "db/migrations/001.sql"],
  ]);
  ignores([
    ["  first_name VARCHAR(40),", "a.sql"],
    ["CREATE TABLE files (\n  hash CHAR(40)\n);", "a.sql"],
    ['\tHashSHA1 string `xorm:"hash_sha1 char(40)"`', "a.go"],
    ['\tContextHash string `xorm:"char(40) index"`', "commit_status.go"],
    ["  commit_message VARCHAR(40),", "a.sql"],
    ["  password_sha CHAR(40),", "a.sql"],
    ["const page = { sha, limit: 40 };"],
    ["  commit_sha CHAR(64) NOT NULL,", "a.sql"],
    ["    char line[41];", "a.c"],
  ]);
});

describe("truncate", () => {
  reports("truncate", "error", [
    ["const short = sha.slice(0, 40);"],
    ["const commit = line.substring(0, 40);"],
    ["  sha: line.slice(0, 40),"],
    ["const oid = line.slice(-41).trim();"],
    ["sha = line[:40]", "a.py"],
    ["head_sha = out.strip()[0:40]", "a.py"],
    ["let oid = &line[..40];", "a.rs"],
    ["sha = line[0, 40]", "a.rb"],
    ["$sha = substr($line, 0, 40);", "a.php"],
    [`echo "\${sha:0:40}"`, "a.sh"],
    ["git ls-remote origin HEAD | cut -c1-40", "a.sh"],
    ["git rev-parse HEAD | head -c 40", "a.sh"],
    ['const args = ["-c", "core.abbrev=40"];'],
    ["git describe --abbrev=40 --always", "a.sh"],
  ]);
  reports("truncate", "warning", [["commits.push(line.slice(0, 40));"]]);
  ignores([
    ["const title = commit.message.slice(0, 40);"],
    ["log(sha, message.slice(0, 40));"],
    ["const preview = text.slice(0, 40);"],
    ["return base64.EncodeToString(sha)[:40]", "a.go"],
    ["const sha = createHash('sha512').digest('hex').slice(0, 40);"],
    ["const shortSha = sha.slice(0, 7);"],
    ["openssl rand -hex 32 | head -c 40", "a.sh"],
    ["const branch = commit.branchName.substring(0, 40);"],
  ]);
});

describe("known-id", () => {
  reports("known-id", "error", [
    [`if (oldrev === "${zeros}") {`],
    [`zero=${zeros}`, "hooks/pre-receive.sh"],
    ["Z40 = '0' * 40", "a.py"],
    ['const NULL_SHA = "0".repeat(40);'],
    ['zeroOID := strings.Repeat("0", 40)', "a.go"],
    ["$null = str_repeat('0', 40);", "a.php"],
    ["const tree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';"],
    ["const blob = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';"],
  ]);
  ignores([
    [`const ZeroAddress = "0x${zeros}";`],
    [`const address = "${zeros}";`],
    [`const big = ${zeros}1n;`],
    ['const padding = "0".repeat(40);'],
    ['const line = "-".repeat(40); // commit separator'],
    [`const NULL_IDS = ["${zeros}", "${"0".repeat(64)}"];`],
    [
      `const NULL_SHA = "${zeros}";\n\n\n\n\n\n\nif (repo.objectFormat === "sha256") {}`,
    ],
    // A pinned id is data, not an assumption about length.
    [
      "uses: actions/checkout@8e8c483db84b4bee98b60c0593521ed34d9990e8",
      "a.yml",
    ],
  ]);
});

describe("one line", () => {
  it("gets one finding, and an error wins over a warning", () => {
    assert.deepEqual(
      verdicts("if (ref.length === 40 && /[0-9a-f]{40}/.test(ref)) {"),
      ["error hex-regex"],
    );
  });
  it("in a Mercurial file is not reported", () => {
    assert.deepEqual(
      verdicts(
        "return preg_match('/^[a-f0-9]{40}$/', $commit);",
        "src/MercurialRequest.php",
      ),
      [],
    );
  });
});
