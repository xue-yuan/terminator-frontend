import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { DEMOS, demoClip, demoStill, knownDemo } from './demos';

describe('demos', () => {
  it('bundles a clip and a still for every demo, and nothing else', () => {
    const files = readdirSync(new URL('../../public/demos', import.meta.url)).sort();
    const expected = Object.keys(DEMOS)
      .flatMap((id) => [demoClip(id), demoStill(id)])
      .map((path) => path.replace('/demos/', ''))
      .sort();
    expect(files).toEqual(expected);
  });

  it('only knows the ids it bundles', () => {
    expect(knownDemo('0596')).toBe('0596');
    for (const id of ['9999', '', null, undefined, 'toString', '__proto__']) expect(knownDemo(id)).toBe(null);
  });
});
