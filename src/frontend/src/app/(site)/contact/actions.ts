'use server';

import { redirect } from 'next/navigation';
import { callApi } from '@/lib/api';
import {
  ACTION_PREFIX,
  GENERAL_TOPICS,
  MAX_EMAIL_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  SCHOOL_PREFIX,
  type ContactFormState,
} from './fields';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERAL = new Set<string>(GENERAL_TOPICS.map(([topic]) => topic));

/** The subject as the API takes it: a general topic, or an action or a school by its slug. */
function topicOf(subject: string): { topic: string; action?: string; school?: string } | null {
  if (GENERAL.has(subject)) return { topic: subject };
  if (subject.startsWith(ACTION_PREFIX)) return { topic: 'ACTION', action: subject.slice(ACTION_PREFIX.length) };
  if (subject.startsWith(SCHOOL_PREFIX)) return { topic: 'SCHOOL', school: subject.slice(SCHOOL_PREFIX.length) };
  return null;
}

const NOT_SENT = 'Le message n’a pas pu être envoyé. Votre texte est conservé\u00a0: réessayez dans quelques minutes.';

/** Checks what was typed, then hands it to the API, which stores it and mails it. */
export async function sendMessage(_previous: ContactFormState | null, form: FormData): Promise<ContactFormState> {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  const values = { subject: text('subject'), name: text('name'), email: text('email'), message: text('message') };
  const errors: ContactFormState['errors'] = {};

  const subject = topicOf(values.subject);
  if (!subject) errors.subject = 'Choisissez à qui vous écrivez.';
  if (!values.name) errors.name = 'Saisissez votre nom.';
  else if (values.name.length > MAX_NAME_LENGTH) errors.name = `${MAX_NAME_LENGTH} caractères au plus.`;
  if (!values.email) errors.email = 'Saisissez votre adresse e-mail, pour que nous puissions vous répondre.';
  else if (values.email.length > MAX_EMAIL_LENGTH || !EMAIL.test(values.email)) {
    errors.email = 'Cette adresse n’est pas valide. Exemple\u00a0: prenom.nom@exemple.fr';
  }
  if (!values.message) errors.message = 'Écrivez votre message.';
  else if (values.message.length > MAX_MESSAGE_LENGTH) errors.message = `${MAX_MESSAGE_LENGTH} caractères au plus.`;
  if (Object.keys(errors).length > 0 || !subject) return { values, errors };

  const startedAt = Number(form.get('startedAt'));
  const response = await callApi('/api/contact', {
    method: 'POST',
    body: {
      ...subject,
      name: values.name,
      email: values.email,
      message: values.message,
      website: String(form.get('website') ?? ''),
      startedAt: Number.isSafeInteger(startedAt) && startedAt >= 0 ? startedAt : 0,
    },
  });
  if (response.status === 202) redirect('/contact?envoye=1');

  if (response.status === 429) {
    return {
      values,
      errors: { form: 'Trop de messages envoyés depuis cette adresse. Votre texte est conservé\u00a0: réessayez dans un quart d’heure.' },
    };
  }
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  if (error === 'unknown_subject') {
    return { values, errors: { subject: 'Ce sujet n’est plus proposé. Choisissez-en un autre.' } };
  }
  return { values, errors: { form: NOT_SENT } };
}
