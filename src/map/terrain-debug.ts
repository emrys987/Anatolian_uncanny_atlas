export function isTerrainDebugEnabled(search: string): boolean {
  return new URLSearchParams(search).get('debug') === 'terrain';
}
