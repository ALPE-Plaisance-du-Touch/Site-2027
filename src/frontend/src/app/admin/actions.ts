'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { callApi } from '@/lib/api';

export async function signOut(): Promise<void> {
  const response = await callApi('/api/auth/sign-out', { method: 'POST' });
  if (!response.ok) throw new Error(`Sign-out refused by the API with status ${response.status}`);

  // The API clears its cookies; repeat it to the browser, which did not call the API itself.
  const jar = await cookies();
  for (const cookie of response.headers.getSetCookie()) {
    const name = cookie.slice(0, cookie.indexOf('='));
    jar.set(name, '', {
      maxAge: 0,
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      // Browsers ignore a cookie with this prefix that is not marked as secure.
      secure: name.startsWith('__Secure-'),
    });
  }
  redirect('/connexion');
}
