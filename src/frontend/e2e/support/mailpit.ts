import { expect } from '@playwright/test';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8026';
// Mailpit gives 50 by default, which a local mailbox passes after enough runs.
const MOST_MESSAGES = 1000;

interface Message {
  ID: string;
}

async function read<Answer>(path: string): Promise<Answer> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/${path}`);
  if (!response.ok) throw new Error(`Mailpit answered ${response.status}`);
  return (await response.json()) as Answer;
}

/** The messages received by an address, newest first. */
export async function messagesTo(address: string): Promise<Message[]> {
  const query = encodeURIComponent(`to:"${address}"`);
  return (await read<{ messages: Message[] }>(`search?limit=${MOST_MESSAGES}&query=${query}`)).messages;
}

/** Waits until an address has received this many messages, and returns the link of the last one. */
export async function signInLink(address: string, count = 1): Promise<string> {
  await expect.poll(async () => (await messagesTo(address)).length).toBe(count);
  const [newest] = await messagesTo(address);
  const { Text } = await read<{ Text: string }>(`message/${newest?.ID}`);
  const link = /https?:\/\/\S+token=\w+/.exec(Text)?.[0];
  if (!link) throw new Error('No sign-in link in the message');
  return link;
}

interface Summary {
  To: { Address: string }[];
  Cc: { Address: string }[] | null;
  ReplyTo: { Address: string }[] | null;
}

/** The messages whose text holds these words, newest first. */
export async function messagesWith(words: string): Promise<Summary[]> {
  const query = encodeURIComponent(`"${words}"`);
  return (await read<{ messages: Summary[] }>(`search?limit=${MOST_MESSAGES}&query=${query}`)).messages;
}
