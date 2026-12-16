/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Aaraprint doesn't offer pay on delivery (owner, Dec 2026): nothing the customer reads may promise it. */
const CLAIM = /\bpay(?:ment)?[\s-]+on[\s-]+delivery\b|\bcash[\s-]+on[\s-]+delivery\b|\bpay the courier\b/i;

const files = ['src', 'public/api'].flatMap((root) =>
  (fs.readdirSync(path.resolve(root), { recursive: true }) as string[])
    .filter((file) => /\.(tsx?|json)$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => path.join(root, file)),
);

describe('payment claims', () => {
  it('never promises pay on delivery in the app, its content pages or the catalogue', () => {
    expect(files.length).toBeGreaterThan(1000);
    expect(files.filter((file) => CLAIM.test(fs.readFileSync(path.resolve(file), 'utf8')))).toEqual([]);
  }, 30_000);
});
