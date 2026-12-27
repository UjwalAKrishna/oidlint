/** What an identifier says about the value it holds. */
export type NameKind = "id" | "maybe" | "text" | "other";

const setOf = (words: string): ReadonlySet<string> => new Set(words.split(" "));

/** Words that mean a Git object id on their own. */
const ID_WORDS = setOf(
  "sha shas oid oids hexsha rev revision treeish committish " +
    "commitsha commithash commitid gitsha githash headsha basesha treesha blobsha " +
    "oldrev newrev oldsha newsha oldoid newoid",
);

/** Words that mean an object id only together with a word such as "commit" or "git". */
const ID_SUFFIXES = setOf(
  "id ids identifier identifiers hash hashes ref object digest sha1 hex",
);
const ID_PREFIXES = setOf("commit git");

/** Names that often hold an id, a line that starts with one, or something else entirely. */
const MAYBE_WORDS = setOf(
  "sha1 hash hashes ref id identifier reference head base parent tree blob object value val version str string s " +
    "line out stdout output result res data buf buffer row entry item fields parts match target source",
);

/** Free text and counts that happen to belong to a commit. */
const TEXT_WORDS = setOf(
  "message messages msg title subject name names body author email description desc summary " +
    "count list lines text label url path file files branch tag tags comment comments commits date time index",
);

const GIT_WORDS = setOf(
  "git github gitlab gitea forgejo bitbucket commit commits submodule submodules gitlink",
);

/** Extra words that settle the matter once a line already has a 40-digit hex pattern. */
const REF_WORDS = setOf(
  "ref refs reference head checkout detached upstream vcs",
);

/** Other things that are 40 characters long, or are stored next to such things. */
const OTHER_WORDS = setOf(
  "checksum checksums shasum sha1sum digest hexdigest integrity token tokens secret secrets password " +
    "passwd apikey fingerprint fingerprints gpg pgp keyid thumbprint address addresses addr wallet eth " +
    "ethereum evm contract solidity keccak torrent infohash magnet etag hmac signature uuid nonce salt " +
    "createhash sha1hex",
);

/** Words strong enough to outweigh one from OTHER_WORDS on the same line. */
const DECISIVE_WORDS = setOf(
  "commit oid oids git hexsha rev revision commitsha commithash commitid gitsha githash committish",
);

const SIZE_WORDS = setOf(
  "len length size hexsz hexsize hexlen sz width chars digits characters",
);

/** Splits camelCase, PascalCase and snake_case names, and plain text, into lower-case words. */
export function wordsOf(text: string): string[] {
  return text
    .replace(/Git(Hub|Lab)/g, (name) => name.toLowerCase())
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z\d]+/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase());
}

const hasAny = (words: readonly string[], set: ReadonlySet<string>): boolean =>
  words.some((word) => set.has(word));

export function classifyName(name: string): NameKind {
  const words = wordsOf(name);
  if (hasAny(words, TEXT_WORDS)) return "text";
  if (hasAny(words, OTHER_WORDS) && !hasAny(words, DECISIVE_WORDS)) {
    return "other";
  }
  if (
    hasAny(words, ID_WORDS) ||
    (hasAny(words, ID_PREFIXES) &&
      (words.length === 1 || hasAny(words, ID_SUFFIXES)))
  ) {
    return "id";
  }
  // "contextHash" says what was hashed, and it is not a commit. Only the bare word stays open.
  return words.length === 1 && MAYBE_WORDS.has(words[0] ?? "")
    ? "maybe"
    : "other";
}

/** Whether a constant such as SHA_LENGTH or OID_HEX_LEN names the length of an id. */
export function classifySizeName(name: string): NameKind {
  const words = wordsOf(name);
  if (!hasAny(words, SIZE_WORDS)) return "other";
  const rest = words.filter((word) => !SIZE_WORDS.has(word));
  if (hasAny(rest, OTHER_WORDS) || hasAny(rest, TEXT_WORDS)) return "other";
  if (hasAny(rest, ID_WORDS) || hasAny(rest, ID_PREFIXES)) return "id";
  return rest.includes("sha1") ? "maybe" : "other";
}

/** How clearly a piece of text talks about Git objects. */
export interface Evidence {
  /** A Git word or an id name. */
  git: boolean;
  /** Like `git`, but also counts words such as "ref" and "head". */
  ref: boolean;
  /** Points to something else that is 40 characters long, and nothing outweighs it. */
  other: boolean;
}

export function evidenceIn(text: string): Evidence {
  const words = wordsOf(text);
  const git = hasAny(words, GIT_WORDS) || hasAny(words, ID_WORDS);
  return {
    git,
    ref: git || hasAny(words, REF_WORDS),
    other: hasAny(words, OTHER_WORDS) && !hasAny(words, DECISIVE_WORDS),
  };
}

const TRANSFORM =
  /\??\.(?:trim|trimEnd|trimStart|strip|rstrip|lstrip|chomp|toString|to_s|decode|as_str|lower|toLowerCase|unwrap)\((?:[^()]*)\)[!?]?$/;

/** Calls that return the text they are given. */
const WRAPPER = /^(?:String|str|string)\((.*)\)$/;

/**
 * The name an expression ends with: `commit.sha.trim()` gives `sha`. For any other call it is the
 * name of the function, because `encode(sha)` is no longer an object id.
 */
export function lastName(expression: string): string | null {
  let rest = expression.trim();
  for (let next = simplify(rest); next !== rest; next = simplify(rest)) {
    rest = next;
  }
  const callee = /([A-Za-z_$][\w$]*)\([^()]*\)[!?]?$/.exec(rest)?.[1];
  return callee ?? /([A-Za-z_$][\w$]*)["'\])!?\s]*$/.exec(rest)?.[1] ?? null;
}

const simplify = (expression: string): string =>
  expression.replace(TRANSFORM, "").replace(WRAPPER, "$1");
