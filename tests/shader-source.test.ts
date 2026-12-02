import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sourceRoot = resolve(process.cwd(), 'src');
const reservedIdentifiers = [
  'active', 'filter', 'input', 'output', 'sample', 'common', 'partition', 'resource', 'subroutine', 'patch',
  'attribute', 'varying', 'restrict', 'coherent', 'volatile', 'buffer', 'shared', 'layout', 'precise', 'cast',
] as const;
const reservedVariableDeclaration = new RegExp(
  String.raw`\b(?:(?:uniform|const|attribute|varying|in|out|lowp|mediump|highp)\s+)*(?:float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?|sampler[A-Za-z0-9_]*)\s+(${reservedIdentifiers.join('|')})\b`,
  'gu',
);

function listTypeScriptSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptSources(path);
    return /\.(?:ts|tsx)$/u.test(entry.name) ? [path] : [];
  });
}

describe('GLSL shader source', () => {
  it('does not use reserved GLSL words as variable names', () => {
    const violations = listTypeScriptSources(sourceRoot).flatMap((path) => {
      const source = readFileSync(path, 'utf8');
      return [...source.matchAll(reservedVariableDeclaration)].map((match) => {
        const line = source.slice(0, match.index ?? 0).split('\n').length;
        return `${path}:${line} declares reserved identifier ${match[1]}`;
      });
    });

    expect(violations).toEqual([]);
  });
});
