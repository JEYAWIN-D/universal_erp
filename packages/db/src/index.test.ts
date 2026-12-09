import { describe, it, expect } from 'vitest';
import { newUuidV7 } from './index.js';

describe('DB Utilities', () => {
  it('generates valid UUID v7 strings', () => {
    const id = newUuidV7();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
