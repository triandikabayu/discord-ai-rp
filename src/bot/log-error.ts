// HTTP error payloads can include authenticated webhook URLs or submitted messages.
export function logError(source: string, error: unknown): void {
  const name = error instanceof Error ? error.name : "UnknownError";
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  console.error(source, name, typeof code === "number" || typeof code === "string" ? code : "");
}
