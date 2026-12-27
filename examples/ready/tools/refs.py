"""Reads the output of git ls-remote."""


def parse(line: str) -> tuple[str, str]:
    sha, ref = line.split("\t", 1)
    if len(sha) not in (40, 64):
        raise ValueError("not a ref line")
    return sha, ref
