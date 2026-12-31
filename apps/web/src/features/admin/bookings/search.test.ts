import { describe, expect, it } from 'vitest';

import { searchFilter } from './search';

describe('bookings search', () => {
  it('reads a reference from "SC-", whatever the case', () => {
    expect(searchFilter(' sc-7k4q ')).toEqual({ reference: 'SC-7K4Q' });
    expect(searchFilter('SC')).toEqual({ reference: 'SC' });
    // A reference is 9 characters at most.
    expect(searchFilter('SC-7K4Q2M9')).toEqual({ reference: 'SC-7K4Q2M' });
  });

  it('reads anything else as part of an email', () => {
    expect(searchFilter('Yasmine.T')).toEqual({ email: 'yasmine.t' });
    expect(searchFilter('scott@example.com')).toEqual({ email: 'scott@example.com' });
    expect(searchFilter('   ')).toEqual({});
  });
});
