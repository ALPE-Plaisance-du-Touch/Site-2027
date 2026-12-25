'use server';

import { redirect } from 'next/navigation';
import type { Membership } from '@/lib/api-types';
import { startOfDay } from '@/lib/dates';
import { MEMBERSHIP_STATUSES, PAYMENT_MEANS } from '@/lib/labels';
import { parseEuros } from '@/lib/money';
import { callAsAccount } from '@/lib/session';
import {
  MAX_COMMENT_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_TEXT_LENGTH,
  type MembershipFormState,
  type NewMembershipFormState,
} from './fields';
import { PATH, recordOf } from './read';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REFUSED = 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.';

const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

function readNew(form: FormData): NewMembershipFormState['values'] {
  const read = reader(form);
  return {
    familyId: read('familyId'),
    firstYear: read('firstYear'),
    joinedOn: read('joinedOn'),
    paymentMeans: read('paymentMeans'),
    paymentReceived: form.get('paymentReceived') === 'on' ? 'on' : '',
    rate: read('rate'),
    fee: read('fee'),
    donation: read('donation'),
    payerEmail: read('payerEmail'),
    comment: read('comment'),
  };
}

export async function createMembership(
  _previous: NewMembershipFormState | null,
  form: FormData,
): Promise<NewMembershipFormState> {
  const values = readNew(form);
  const errors: NewMembershipFormState['errors'] = {};
  const joinedAt = values.joinedOn ? startOfDay(values.joinedOn) : null;
  const fee = parseEuros(values.fee);
  const donation = values.donation ? parseEuros(values.donation) : 0;
  if (!values.familyId) errors.form = 'Choisissez d’abord la famille.';
  if (values.joinedOn && !joinedAt) errors.joinedOn = 'Choisissez une date, par exemple 15/09/2026.';
  if (!PAYMENT_MEANS.has(values.paymentMeans)) errors.paymentMeans = 'Choisissez le mode de règlement.';
  if (fee === null) errors.fee = 'Saisissez la cotisation en euros. Exemple\u00a0: 15';
  if (donation === null) errors.donation = 'Saisissez un montant en euros, ou laissez vide. Exemple\u00a0: 5';
  if (values.rate.length > MAX_TEXT_LENGTH) errors.rate = `${MAX_TEXT_LENGTH} caractères au plus.`;
  if (values.payerEmail && (values.payerEmail.length > MAX_EMAIL_LENGTH || !EMAIL.test(values.payerEmail))) {
    errors.payerEmail = 'Cette adresse n’est pas valide. Exemple\u00a0: camille.martin@exemple.fr';
  }
  if (values.comment.length > MAX_COMMENT_LENGTH) errors.comment = `${MAX_COMMENT_LENGTH} caractères au plus.`;
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Membership>('/api/memberships', {
    method: 'POST',
    body: {
      familyId: values.familyId,
      firstYear: Number(values.firstYear),
      ...(joinedAt && { joinedAt }),
      paymentMeans: values.paymentMeans,
      paymentReceived: values.paymentReceived === 'on',
      rate: values.rate || null,
      feeCents: fee,
      donationCents: donation,
      payerEmail: values.payerEmail.toLowerCase() || null,
      comment: values.comment || null,
    },
  });
  if (result.ok) redirect(`${recordOf(result.data.id)}?fait=adhesion-creee`);
  if (result.error === 'unknown_year') {
    return { values, errors: { form: 'Cette année scolaire n’existe pas encore\u00a0: créez-la dans «\u00a0Années scolaires\u00a0».' } };
  }
  return { values, errors: { form: REFUSED } };
}

export async function updateMembership(
  id: string,
  _previous: MembershipFormState | null,
  form: FormData,
): Promise<MembershipFormState> {
  const read = reader(form);
  const values = { status: read('status'), comment: read('comment') };
  const errors: MembershipFormState['errors'] = {};
  if (!MEMBERSHIP_STATUSES.has(values.status)) errors.status = 'Choisissez un statut de la liste.';
  if (values.comment.length > MAX_COMMENT_LENGTH) errors.comment = `${MAX_COMMENT_LENGTH} caractères au plus.`;
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/memberships/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { status: values.status, comment: values.comment || null },
  });
  if (result.ok) redirect(`${recordOf(id)}?fait=adhesion-modifiee`);
  if (result.error === 'payment_not_received') {
    return { values, errors: { status: 'Marquez d’abord le règlement comme reçu\u00a0: c’est ce qui valide l’adhésion.' } };
  }
  return { values, errors: { form: REFUSED } };
}

/** « Reçu »: from the list or the record, back where it was asked. */
export async function markReceived(id: string, back: string): Promise<void> {
  const result = await callAsAccount(`/api/memberships/${encodeURIComponent(id)}/payment-received`, { method: 'POST' });
  // Only a page of this folder: the address is ours, bound when the page rendered.
  const page = back.startsWith(PATH) ? back : PATH;
  const url = new URL(page, 'http://site');
  url.searchParams.delete('fait');
  url.searchParams.delete('erreur');
  url.searchParams.set(result.ok ? 'fait' : 'erreur', result.ok ? 'reglement-recu' : result.error);
  redirect(`${url.pathname}${url.search}`);
}
