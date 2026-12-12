import { describe, expect, it } from 'vitest';
import { missingKeys, t } from '../src/i18n';

describe('i18n', () => {
  it('Spanish and English have the same keys', () => {
    expect(missingKeys()).toEqual([]);
  });
  it('translates nested parameters', () => {
    expect(t('es', 'watch.nothing', { district: 'park' })).toBe('Nada raro en Parque.');
    expect(t('en', 'watch.nothing', { district: 'park' })).toBe('Nothing unusual in Park.');
  });
});
