import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, configureSession, requestId } from '../lib/api';
const AppContext = createContext(null);
export function AppProvider({ children }) {
  const [session, setSession] = useState(null),
    [booting, setBooting] = useState(true),
    [authError, setAuthError] = useState('');
  const [childId, setChildId] = useState(''),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(null);
  const mutation = useRef(false),
    dataRef = useRef(null),
    childRef = useRef(''),
    retryRef = useRef(null),
    userRef = useRef(null),
    toastTimer = useRef(null),
    avatarGeneration = useRef(0),
    loadGeneration = useRef(0);
  const notify = useCallback((message, action) => {
    setToast({ message, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 12000 : 5000);
  }, []);
  function acceptSession(value) {
    if (userRef.current !== value.user.id) {
      loadGeneration.current++;
      setData(null);
      dataRef.current = null;
      userRef.current = value.user.id;
      setToast(null);
    }
    configureSession(value.csrf, () => {
      loadGeneration.current++;
      userRef.current = null;
      dataRef.current = null;
      setSession(null);
      setData(null);
      setChildId('');
    });
    setSession(value);
    setChildId((current) =>
      value.children.some((c) => c.id === current) ? current : value.children[0]?.id || '',
    );
    setAuthError('');
  }
  const refreshSession = useCallback(async () => {
    const generation = avatarGeneration.current;
    try {
      const value = await api('/auth/me');
      if (generation === avatarGeneration.current) acceptSession(value);
    } catch (e) {
      if (e.status !== 401) setAuthError(e.message);
    } finally {
      setBooting(false);
    }
  }, []);
  useEffect(() => {
    refreshSession();
    return () => clearTimeout(toastTimer.current);
  }, [refreshSession]);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  useEffect(() => {
    childRef.current = childId;
  }, [childId]);
  const refresh = useCallback(async (silent = false, id = childRef.current) => {
    if (!id) return;
    const generation = ++loadGeneration.current;
    if (!silent) setLoading(true);
    try {
      const value = await api('/profiles/' + id);
      if (generation === loadGeneration.current) {
        setData(value);
        dataRef.current = value;
        setError('');
      }
    } catch (e) {
      if (generation === loadGeneration.current) {
        setError(e.message);
        if (!silent) setData(null);
      }
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!session || !childId) return;
    dataRef.current = null;
    setData(null);
    refresh(false, childId);
  }, [session?.user.id, childId, refresh]);
  useEffect(() => {
    if (!session) return;
    const poll = () => {
      if (
        !document.hidden &&
        !mutation.current &&
        !document.querySelector('dialog[open]') &&
        !document.activeElement?.closest('form')
      )
        refresh(true);
    };
    const focus = () => {
      refreshSession();
      poll();
    };
    const timer = setInterval(poll, 15000);
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [session?.user.id, refresh, refreshSession]);
  async function login(values) {
    const value = await api('/auth/login', { method: 'POST', body: values });
    acceptSession(value);
  }
  async function register(values) {
    acceptSession(await api('/auth/register', { method: 'POST', body: values }));
  }
  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    configureSession('');
    loadGeneration.current++;
    userRef.current = null;
    setToast(null);
    setSession(null);
    setChildId('');
    setData(null);
    dataRef.current = null;
  }
  async function perform(action, version = dataRef.current?.version) {
    if (mutation.current) throw new Error('Tunggu proses sebelumnya selesai.');
    if (!dataRef.current || !childRef.current) throw new Error('Tunggu data selesai dimuat.');
    mutation.current = true;
    loadGeneration.current++;
    setLoading(false);
    setBusy(true);
    const id = childRef.current,
      key = JSON.stringify({ id, version, action });
    const command = retryRef.current?.key === key ? retryRef.current : { key, id: requestId() };
    retryRef.current = command;
    try {
      const result = await api('/profiles/' + id + '/actions', {
        method: 'POST',
        headers: { 'X-Request-Id': command.id },
        body: { action, version },
      });
      retryRef.current = null;
      if (id === childRef.current) {
        setData(result);
        dataRef.current = result;
        setError('');
      }
      return result;
    } catch (e) {
      if (e.status) retryRef.current = null;
      if (e.status === 409) await refresh(true, id);
      throw e;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function addChild(values) {
    const result = await api('/children', { method: 'POST', body: values });
    setSession((previous) => ({ ...previous, children: result.children }));
    setChildId(result.id);
    return result;
  }
  async function updateAvatar(values) {
    const { avatar } = await api('/account/avatar', { method: 'PUT', body: values });
    avatarGeneration.current++;
    setSession((previous) => {
      if (previous?.csrf !== session.csrf) return previous;
      return {
        ...previous,
        user: { ...previous.user, avatar },
        children: previous.children.map((child) =>
          child.id === previous.user.childId ? { ...child, avatar } : child,
        ),
      };
    });
  }
  return (
    <AppContext.Provider
      value={{
        session,
        booting,
        authError,
        refreshSession,
        login,
        register,
        logout,
        childId,
        setChildId,
        profile: data?.profile,
        version: data?.version,
        loading,
        error,
        busy,
        perform,
        refresh,
        notify,
        toast,
        dismissToast: () => setToast(null),
        addChild,
        updateAvatar,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
export const useApp = () => useContext(AppContext);
