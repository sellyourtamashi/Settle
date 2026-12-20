import type { Citation } from './answer';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
  status?: 'searching';
  citations?: Citation[];
}

export interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}

const STORAGE_KEY = 'settle.chats';

export function newId(): string {
  return crypto.randomUUID();
}

export function loadChats(): Chat[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const chats: Chat[] = raw ? JSON.parse(raw) : [];
    return chats.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveChats(chats: Chat[]): void {
  const clean = chats.map((chat) => ({
    ...chat,
    messages: chat.messages.map(({ status: _status, ...message }) => message),
  }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
}

export function titleFrom(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 48 ? `${clean.slice(0, 47).trimEnd()}…` : clean;
}

export type Period = 'Today' | 'Yesterday' | 'Previous 7 days' | 'Older';

export function periodOf(timestamp: number, now = Date.now()): Period {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  if (timestamp >= startOfToday.getTime()) return 'Today';
  if (timestamp >= startOfToday.getTime() - day) return 'Yesterday';
  if (timestamp >= startOfToday.getTime() - 7 * day) return 'Previous 7 days';
  return 'Older';
}
