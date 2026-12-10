import { createContext, useContext, useEffect, useState } from 'react';
const RouterContext = createContext(null);
const legacyPaths = new Map([
  ['/dompet-demo', '/dompet'],
  ['/kantin-demo', '/kantin'],
]);
const canonicalPath = (path) => legacyPaths.get(path) ?? path;

export function Router({ children }) {
  const [path, setPath] = useState(() => canonicalPath(window.location.pathname));
  useEffect(() => {
    const pop = () => {
      const { pathname, search, hash } = window.location;
      const canonical = canonicalPath(pathname);
      if (canonical !== pathname)
        window.history.replaceState(window.history.state, '', canonical + search + hash);
      setPath(canonical);
    };
    pop();
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  function navigate(to, replace = false) {
    const url = new URL(to, window.location.href);
    url.pathname = canonicalPath(url.pathname);
    if (url.origin !== window.location.origin || url.href === window.location.href) return;
    window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
    setPath(url.pathname);
    window.scrollTo({ top: 0 });
  }
  return <RouterContext.Provider value={{ path, navigate }}>{children}</RouterContext.Provider>;
}
export const useRouter = () => useContext(RouterContext);
export function Link({ to, onClick, children, ...props }) {
  const { navigate } = useRouter();
  return (
    <a
      href={to}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (
          !event.defaultPrevented &&
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
