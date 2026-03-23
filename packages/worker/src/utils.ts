export function parseIntParam(val: string | undefined, defaultVal: number): number {
  const n = parseInt(val ?? '', 10)
  return isNaN(n) || n < 0 ? defaultVal : n
}
