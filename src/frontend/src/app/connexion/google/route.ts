import { callApi } from '@/lib/api';

function redirectTo(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

/**
 * Starts signing in with Google. A read that triggers a write, which is safe here: it only
 * prepares the visit to Google, where the person still has to choose an account.
 */
export async function GET(): Promise<Response> {
  try {
    const response = await callApi('/api/auth/sign-in/google', { method: 'POST' });
    if (response.ok) {
      const { url } = (await response.json()) as { url: string };
      // The cookie ties the return from Google to this browser.
      return redirectTo(url, response.headers.getSetCookie());
    }
    if (response.status === 429) return redirectTo('/connexion?error=too_many_requests');
    console.error(`Google sign-in refused by the API with status ${response.status}`);
  } catch (error) {
    console.error('Google sign-in not started', error);
  }
  return redirectTo('/connexion?error=unavailable');
}
