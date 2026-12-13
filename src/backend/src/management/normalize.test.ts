import { describe, expect, it } from 'vitest';
import { displayPhone, fold, nameKey, phoneKey, sameFirstName, storedPhone } from './normalize.js';

describe('normalisations', () => {
  it('folds case and accents', () => {
    expect(fold('  Élodie ')).toBe('elodie');
    expect(fold(null)).toBe('');
    expect(nameKey('Jean-Éric')).toBe('jeaneric');
  });

  it('finds the same phone whatever its writing', () => {
    for (const written of ['06 12 34 56 78', '06.12.34.56.78', '+33 6 12 34 56 78', '0033612345678', '33612345678@s.whatsapp.net']) {
      expect(phoneKey(written), written).toBe('33612345678');
    }
  });

  it('keeps a foreign number, and refuses what is too short', () => {
    expect(phoneKey('+32 470 12 34 56')).toBe('32470123456');
    expect(phoneKey('12 34 56')).toBeNull();
    expect(phoneKey('')).toBeNull();
    expect(storedPhone('06 12 34 56 78')).toBe('+33612345678');
  });

  it('shows a French phone in pairs', () => {
    expect(displayPhone('+33612345678')).toBe('+33 6 12 34 56 78');
    expect(displayPhone('+32470123456')).toBe('+32470123456');
  });

  it('takes two first names as compatible when equal or when one is unknown', () => {
    expect(sameFirstName('Camille', 'camille')).toBe(true);
    expect(sameFirstName('', 'Camille')).toBe(true);
    expect(sameFirstName('Camille', 'Dominique')).toBe(false);
  });
});
