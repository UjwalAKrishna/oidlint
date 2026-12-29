"""Reads the output of git ls-remote."""


def parse(line: str) -> tuple[str, str]:
    sha = line[:40]
    if len(sha) != 40:
        raise ValueError("not a ref line")
    return sha, line[41:]
