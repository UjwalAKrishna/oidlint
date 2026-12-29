const SHA_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export function readHead(payload: { after: string }): string {
  if (!SHA_PATTERN.test(payload.after)) {
    throw new Error("Not a commit id");
  }
  return payload.after;
}

export function commitTitle(message: string): string {
  return message.slice(0, 40);
}
