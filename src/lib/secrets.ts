import { isDesktop } from './platform';

const BROWSER_KEY = 'settle.apiKey';

export async function loadApiKey(): Promise<string | null> {
  if (isDesktop) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string | null>('load_api_key');
  }
  return localStorage.getItem(BROWSER_KEY);
}

export async function saveApiKey(key: string): Promise<void> {
  if (isDesktop) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('save_api_key', { key });
    return;
  }
  localStorage.setItem(BROWSER_KEY, key);
}

export async function deleteApiKey(): Promise<void> {
  if (isDesktop) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('delete_api_key');
    return;
  }
  localStorage.removeItem(BROWSER_KEY);
}
