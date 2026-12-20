import { isDesktop } from './platform';

export async function request(url: string, init: RequestInit): Promise<Response> {
  if (isDesktop) {
    const { fetch } = await import('@tauri-apps/plugin-http');
    return fetch(url, init);
  }
  return fetch(url, init);
}
