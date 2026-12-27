import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maskComments, type Syntax } from "../src/lexer.ts";

const check = (syntax: Syntax, source: string, expected: string): void => {
  const masked = maskComments(source, syntax);
  assert.equal(masked.length, source.length, "offsets must not move");
  assert.equal(masked.replace(/ +(?=\n|$)/g, ""), expected);
};

describe("maskComments", () => {
  it("removes line and block comments and keeps line breaks", () => {
    check("c", "a // b\nc /* d\ne */ f", "a\nc\n     f");
  });
  it("keeps comment markers inside strings", () => {
    check("c", 'x = "http://a"; // b', 'x = "http://a";');
    check("c", "x = '/*'; y", "x = '/*'; y");
    check("c", "x = `a\n// b`; y", "x = `a\n// b`; y");
  });
  it("keeps slashes that are escaped in a regex literal", () => {
    check("c", "/\\/\\/[^/]+/.test(a) // b", "/\\/\\/[^/]+/.test(a)");
  });
  it("limits an unbalanced quote to its line", () => {
    check("c", "/['\"]/.test(a)\nb // c", "/['\"]/.test(a)\nb");
  });
  it("treats Python docstrings as comments, other triple quotes as strings", () => {
    check("python", '"""doc\n# x"""\na = """b # c"""', '\n\na = """b # c"""');
  });
  it("needs a space before # in shell", () => {
    check("hash", "n=$" + "{#sha} # length", "n=$" + "{#sha}");
    check("hash", "# a\nb", "\nb");
  });
  it("tells Rust lifetimes from character literals", () => {
    check("rust", "fn f<'a>(x: &'a str) // c", "fn f<'a>(x: &'a str)");
    check("rust", "let c = '\"'; // d", "let c = '\"';");
  });
  it("knows SQL and PowerShell comments", () => {
    check("sql", "a -- b\nc", "a\nc");
    check("powershell", "a <# b\nc #> d", "a\n     d");
  });
  it("copes with an unterminated comment or string", () => {
    check("c", "a /* b", "a");
    check("c", "a `b", "a `b");
    check("c", "a \\", "a \\");
  });
});
