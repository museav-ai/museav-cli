export function useJsonOutput(json?: boolean): boolean {
  return json ?? !process.stdout.isTTY
}

export function writeJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`)
}
