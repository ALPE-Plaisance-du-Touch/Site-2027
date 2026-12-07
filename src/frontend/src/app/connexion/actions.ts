'use server';

import { redirect } from 'next/navigation';
import { callApi } from '@/lib/api';
import { INVALID_EMAIL } from './messages';

async function sendLink(email: FormDataEntryValue | null): Promise<string> {
  try {
    const response = await callApi('/api/auth/sign-in/magic-link', {
      method: 'POST',
      body: { email: typeof email === 'string' ? email.trim() : '' },
    });
    if (response.ok) return 'envoye=1';
    if (response.status === 400) return `error=${INVALID_EMAIL}`;
    if (response.status === 429) return 'error=too_many_requests';
    console.error(`Sign-in link refused by the API with status ${response.status}`);
  } catch (error) {
    console.error('Sign-in link not requested', error);
  }
  return 'error=unavailable';
}

/** The address never goes into the URL: it would end up in logs and in the browser history. */
export async function requestSignInLink(form: FormData): Promise<void> {
  redirect(`/connexion?${await sendLink(form.get('email'))}`);
}
