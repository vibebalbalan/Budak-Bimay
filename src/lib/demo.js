import { useCallback, useEffect, useRef, useState } from 'react';
import { api, requestId } from './api';

export const demoDays = 5;
export const dailyDemoBudget = (balance, reserved) =>
  Math.floor(Math.max(0, balance - reserved) / demoDays);

export function useDemoWallet(childId = '') {
  const [state, setState] = useState({ id: childId });
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const run = ++generation.current;
    try {
      const suffix = childId ? '?child=' + encodeURIComponent(childId) : '';
      const data = await api('/demo/wallet' + suffix);
      if (run === generation.current) setState({ id: childId, data });
    } catch (error) {
      if (run === generation.current)
        setState((current) => ({
          id: childId,
          data: current.id === childId ? current.data : undefined,
          error: error.message,
        }));
    }
  }, [childId]);
  useEffect(() => {
    refresh();
    const poll = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(poll, 10000);
    window.addEventListener('focus', poll);
    window.addEventListener('myuang:refresh', poll);
    return () => {
      generation.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
      window.removeEventListener('myuang:refresh', poll);
    };
  }, [refresh]);
  return { ...(state.id === childId ? state : {}), refresh };
}

export function useDemoCommand() {
  const retry = useRef(null);
  return async function submit(path, body) {
    const key = JSON.stringify({ path, body });
    const id = retry.current?.key === key ? retry.current.id : requestId();
    retry.current = { key, id };
    try {
      const result = await api(path, { method: 'POST', headers: { 'X-Request-Id': id }, body });
      retry.current = null;
      return result;
    } catch (error) {
      if (error.status >= 400 && error.status < 500) retry.current = null;
      throw error;
    }
  };
}
