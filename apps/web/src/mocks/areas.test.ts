import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseMockAreas } from './areas';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseMockAreas', () => {
  it('mocks every area when the setting is missing', () => {
    expect(parseMockAreas(undefined)).toEqual(['guest', 'customer', 'admin']);
  });

  it('mocks nothing when the setting is empty', () => {
    expect(parseMockAreas('')).toEqual([]);
    expect(parseMockAreas(' , ')).toEqual([]);
  });

  it('reads a comma-separated list, ignoring case, spaces and repeats', () => {
    expect(parseMockAreas('guest, Customer,guest')).toEqual(['guest', 'customer']);
  });

  it('reports and ignores unknown areas', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(parseMockAreas('guest,payments')).toEqual(['guest']);
    expect(warn).toHaveBeenCalledOnce();
  });
});
