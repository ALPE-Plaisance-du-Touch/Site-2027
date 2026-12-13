'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';

const PATH = '/admin/presences';

/** The people shown on the page: those ticked came, the others did not. */
export async function saveAttendance(eventId: string, form: FormData): Promise<void> {
  const shown = form.getAll('shown').map(String);
  const present = form.getAll('present').map(String).filter((id) => shown.includes(id));
  const result = await callAsAccount(`/api/attendance/events/${encodeURIComponent(eventId)}`, {
    method: 'POST',
    body: { present, absent: shown.filter((id) => !present.includes(id)) },
  });
  const record = `${PATH}/${encodeURIComponent(eventId)}`;
  redirect(result.ok ? `${record}?fait=presences-enregistrees` : `${record}?erreur=${result.error}`);
}
