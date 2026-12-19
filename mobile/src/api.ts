import type { CanvasBlock } from './Canvas';
import type { SurfaceMessage } from './Surface';
import 'react-native-get-random-values';
import * as Keychain from 'react-native-keychain';
import { ENDPOINT } from './endpoint';

export type Message = {
  id: number;
  created: number;
  role: 'user' | 'bot' | 'system';
  content: string;
  surface?: SurfaceMessage[];
  canvas?: CanvasBlock[];
  spot?: { block: number; item: number };
  options?: { label: string; hint?: string }[];
  replyTo?: number | null;
  fileId?: string;
  name?: string;
  size?: number;
  mime?: string;
  photoSource?: string;
  workTitle?: string;
};
export type Attachment = { name: string; data: string };
export type Page = { items: Message[]; more: boolean };
export type Ahead = { turnId: number; title: string; preview: string };
export type WorkItem = {
  id: number;
  state: 'ready' | 'running' | 'waiting' | 'paused' | 'done';
  title: string;
  progress: number;
  note: string;
  delivery?: Message;
};
export type Snapshot = Page & {
  work?: WorkItem[];
  ahead?: Ahead;
  reset: boolean;
  version: string;
  generation: string;
  working: boolean;
  partial: string;
  activeId?: number;
  vision: boolean;
  voice: boolean;
  realtime?: boolean;
};
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
export function requestId() {
  const values = new Uint8Array(16);
  (
    globalThis as typeof globalThis & {
      crypto: { getRandomValues(v: Uint8Array): Uint8Array };
    }
  ).crypto.getRandomValues(values);
  // Set the UUID v4 version and the RFC variant bits.
  values[6] = (values[6] % 16) + 64;
  values[8] = (values[8] % 64) + 128;
  return Array.from(
    values,
    (v, i) =>
      ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0'),
  ).join('');
}

export async function request<T>(
  path: string,
  token?: string,
  payload?: object,
  controller = new AbortController(),
): Promise<T> {
  const timer = setTimeout(
    () => controller.abort(),
    path.startsWith('/voice/')
      ? 42000
      : path.startsWith('/chat')
      ? 30000
      : 20000,
  );
  try {
    const res = await fetch(ENDPOINT + '/v1' + path, {
      method: payload ? 'POST' : 'GET',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal,
    });
    const result = await res.json();
    if (!res.ok) throw new ApiError(result?.error || '请求失败', res.status);
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('暂时连不上助手，请检查网络或服务。', 0);
  } finally {
    clearTimeout(timer);
  }
}

const service = 'com.tokeny.personal.' + ENDPOINT;
export async function restore() {
  const item = await Keychain.getGenericPassword({ service });
  return item ? item.password : null;
}
export async function login(username: string, password: string) {
  const { token } = await request<{ token: string }>('/login', undefined, {
    username,
    password,
  });
  try {
    const saved = await Keychain.setGenericPassword('session', token, {
      service,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    if (!saved) throw new Error();
    return token;
  } catch {
    request('/logout', token, {}).catch(() => {});
    throw new Error('手机无法安全保存登录凭证，请解锁后再试。');
  }
}
export async function forget() {
  await Keychain.resetGenericPassword({ service });
}
