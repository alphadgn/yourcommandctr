import { describe, expect, it } from 'vitest';
import { filterBusinesses } from './businessSearch';

const row = (name: string, type: string, city = 'Atlanta', zip = '30349') =>
  ({ name, type, street_address: '5600 Mason Rd', city, state: 'GA', zip_code: zip });
const rows = [...Array.from({ length: 11 }, (_, i) => row(`Shop ${i}`, 'repair')), row('Zed Yard', 'auto_parts_used', 'Macon', '31201')];

describe('business search', () => {
  it('finds a match beyond the tenth row', () => {
    expect(filterBusinesses(rows, 'zed').map((b) => b.name)).toEqual(['Zed Yard']);
  });
  it.each(['used auto parts', 'mason rd', 'macon', 'ga 31201', '31201'])('matches name, type or address: %s', (query) => {
    expect(filterBusinesses(rows, query).map((b) => b.name)).toContain('Zed Yard');
  });
  it.each(['6784467343', '(678) 446-7343'])('matches a phone number: %s', (query) => {
    const listed = { ...row('Phone Lot', 'dealer'), phone: '(678) 446-7343' };
    expect(filterBusinesses([...rows, listed], query).map((b) => b.name)).toEqual(['Phone Lot']);
  });
  it('keeps the list order and returns everything when cleared', () => {
    expect(filterBusinesses(rows, 'shop').map((b) => b.name)).toEqual(rows.slice(0, 11).map((b) => b.name));
    expect(filterBusinesses(rows, '  ')).toEqual(rows);
    expect(filterBusinesses(rows, 'nothing here')).toEqual([]);
  });
});
