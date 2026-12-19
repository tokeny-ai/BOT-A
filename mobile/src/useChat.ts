import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  ApiError,
  request,
  type Message,
  type Page,
  type Snapshot,
} from './api';

export function merge(existing: Message[], fresh: Message[]) {
  if (!fresh.length) return existing;
  const map = new Map(existing.map(m => [m.id, m]));
  for (const message of fresh) map.set(message.id, message);
  return Array.from(map.values()).sort((a, b) => b.id - a.id);
}

export function useChat(token: string, expired: () => void) {
  const [items, setItems] = useState<Message[]>([]);
  const [state, setState] = useState({
    work: undefined as Snapshot['work'],
    ahead: undefined as Snapshot['ahead'],
    connected: false,
    ready: false,
    partial: '',
    activeId: undefined as number | undefined,
    working: false,
    vision: false,
    voice: false,
    realtime: false,
  });
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef('');
  const arriving = useRef(new Set<number>());
  const reading = useRef(false);
  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) expired();
      else setError(e instanceof Error ? e.message : '暂时无法处理，请重试');
    },
    [expired],
  );

  useEffect(() => {
    let alive = true,
      cursor = 0,
      version = '',
      failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const poll = async () => {
      if (!alive) return;
      const current = new AbortController();
      controller = current;
      const query = generation.current
        ? '?after=' +
          cursor +
          '&generation=' +
          generation.current +
          (version ? '&version=' + version : '')
        : '';
      try {
        const data = await request<Snapshot>(
          '/chat' + query,
          token,
          undefined,
          current,
        );
        if (!alive || current !== controller) return;
        failures = 0;
        generation.current = data.generation;
        if (data.reset) {
          cursor = 0;
          setMore(data.more);
        }
        const backlog = !data.reset && data.more;
        if (data.reset) arriving.current.clear();
        else if (!backlog)
          for (const m of data.items)
            if (m.role === 'bot' && !m.fileId) arriving.current.add(m.id);
        version = backlog ? '' : data.version;
        cursor = data.items.at(-1)?.id ?? cursor;
        setItems(prev => merge(data.reset ? [] : prev, data.items));
        setState({
          work: data.work,
          ahead: data.ahead,
          connected: true,
          ready: true,
          working: data.working,
          partial: data.partial,
          activeId: data.activeId,
          vision: data.vision,
          voice: !!data.voice,
          realtime: !!data.realtime,
        });
        timer = setTimeout(poll, backlog ? 0 : 80);
      } catch (e) {
        if (!alive || controller !== current) return;
        if (e instanceof ApiError && e.status === 401) {
          expired();
          return;
        }
        setState(prev => ({ ...prev, connected: false, ready: true }));
        version = '';
        timer = setTimeout(poll, Math.min(15000, 1000 * 2 ** failures++));
      }
    };
    const cancel = () => {
      if (timer !== undefined) clearTimeout(timer);
      const old = controller;
      controller = undefined;
      old?.abort();
    };
    const sub = AppState.addEventListener('change', next => {
      cancel();
      if (next === 'active') {
        version = '';
        poll();
      }
    });
    poll();
    return () => {
      alive = false;
      cancel();
      sub.remove();
    };
  }, [token, expired]);

  const older = async () => {
    if (!more || !items.length || reading.current) return;
    reading.current = true;
    setLoading(true);
    const start = generation.current;
    try {
      const page = await request<Page>(
        '/chat?before=' + items[items.length - 1].id,
        token,
      );
      if (start === generation.current) {
        setItems(prev => merge(prev, page.items));
        setMore(page.more);
      }
    } catch (e) {
      handleError(e);
    } finally {
      reading.current = false;
      setLoading(false);
    }
  };
  return {
    arriving,
    items,
    state,
    older,
    loading,
    more,
    error,
    setError,
    handleError,
  };
}
