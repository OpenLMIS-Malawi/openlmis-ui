import { expect, it } from 'vitest';
import { requisitionProductName } from '@/features/requisitions/lib/malawi-product-name';

it('appends the stored pack size only when the exact suffix is absent', () => {
  expect(requisitionProductName({ fullProductName: 'Product', netContent: 10 })).toBe(
    'Product (10)',
  );
  expect(requisitionProductName({ fullProductName: 'Product (10) kit', netContent: 10 })).toBe(
    'Product (10) kit',
  );
  expect(requisitionProductName({ fullProductName: 'Product (1)', netContent: 10 })).toBe(
    'Product (1) (10)',
  );
  expect(requisitionProductName({ fullProductName: 'Product' })).toBe('Product');
  expect(requisitionProductName({ fullProductName: '', netContent: 10 })).toBe('');
  expect(requisitionProductName({ netContent: 10 })).toBeUndefined();
});
