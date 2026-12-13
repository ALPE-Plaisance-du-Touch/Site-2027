import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canMove, formSlugOf, itemRefsOf, readOrder, statusOfItem, statusOfPayment } from './orders.js';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

describe('an order', () => {
  it('gives its memberships, parents, schools and donation', () => {
    const order = readOrder(fixture('order-new-family'));
    expect(order).toMatchObject({ formSlug: 'adhesion-2026-2027', payerEmail: 'camille.essai@example.org', donationCents: 500 });
    expect(order.memberships).toHaveLength(1);
    const [membership] = order.memberships;
    expect(membership).toMatchObject({ ref: '70001', amountCents: 1500, state: 'Processed', paymentMeans: 'CARD', rate: 'Adhésion famille' });
    expect(membership?.parents).toEqual([
      { firstName: 'Camille', lastName: 'Essai', email: 'camille.essai@example.org', phone: '+33600001001', occupation: 'Boulangère' },
      { firstName: 'Dominique', lastName: 'Essai', email: 'dominique.essai@example.org', phone: '+33600001002', occupation: '' },
    ]);
    // « Non » is no school.
    expect(membership?.schools).toEqual(['ALPHONSE DAUDET', 'Collège Jules Verne', 'Lycée Saint-Exupéry (Toulouse)']);
  });

  it('is paid by cheque or cash when its answer or its rate says so', () => {
    const withAnswer = (answer: string, rate = 'Adhésion') =>
      readOrder({
        data: {
          date: '2026-09-05T10:00:00+02:00',
          items: [{ id: 1, type: 'Membership', name: rate, customFields: [{ name: 'Mode de règlement', answer }] }],
        },
      }).memberships[0]?.paymentMeans;
    expect(withAnswer('En espèces')).toBe('CASH');
    expect(withAnswer('Par chèque')).toBe('CHEQUE');
    expect(withAnswer('', 'Adhésion (règlement par CHÈQUE)')).toBe('CHEQUE');
    expect(withAnswer('')).toBe('CARD');
  });

  it('is refused when it cannot be read', () => {
    expect(() => readOrder({ eventType: 'Order' })).toThrow();
    expect(() => readOrder({ data: { items: [] } })).toThrow();
  });

  it('names its items and its form, as a payment does', () => {
    expect(itemRefsOf(fixture('payment-authorized'))).toEqual(['70001', '70002']);
    expect(formSlugOf(fixture('payment-authorized'))).toBe('adhesion-2026-2027');
    expect(formSlugOf(fixture('order-other-form'))).toBe('bourse-aux-vetements-2026');
    expect(itemRefsOf('not an object')).toEqual([]);
  });
});

describe('statuses', () => {
  it('validate a card paid, and leave a cheque waiting for the treasury', () => {
    expect(statusOfItem('Processed', 'CARD')).toBe('VALIDATED');
    expect(statusOfItem('Registered', 'CARD')).toBe('PENDING');
    expect(statusOfItem('Processed', 'CHEQUE')).toBe('PENDING');
    expect(statusOfItem('Refunding', 'CARD')).toBe('REFUNDED');
    expect(statusOfItem('Contested', 'CASH')).toBe('CANCELLED');
    expect(statusOfItem('', 'CARD')).toBe('PENDING');
    expect(statusOfPayment('Authorized')).toBe('VALIDATED');
    expect(statusOfPayment('Refunded')).toBe('REFUNDED');
    expect(statusOfPayment('Pending')).toBeNull();
  });

  it('never step back', () => {
    expect(canMove('PENDING', 'VALIDATED')).toBe(true);
    expect(canMove('VALIDATED', 'REFUNDED')).toBe(true);
    expect(canMove('VALIDATED', 'PENDING')).toBe(false);
    expect(canMove('REFUNDED', 'VALIDATED')).toBe(false);
    expect(canMove('CANCELLED', 'REFUNDED')).toBe(false);
    expect(canMove('VALIDATED', 'VALIDATED')).toBe(false);
  });
});
