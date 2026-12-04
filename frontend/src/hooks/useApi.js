import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

// Loads GET {path}?{query} and reloads whenever path or query changes.
//   const { data, error, loading, reload } = useApi('/cuisines');
// Pass path = null to skip loading (e.g. until an id is known).
// A newer request cancels the previous one, so stale responses never win.
export function useApi(path, query) {
  const [state, setState] = useState({ data: null, error: null, loading: path !== null });
  const [version, setVersion] = useState(0);
  const queryKey = JSON.stringify(query ?? {});

  useEffect(() => {
    if (path === null) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api.get(path, JSON.parse(queryKey), { signal: controller.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ data: null, error, loading: false });
      });
    return () => controller.abort();
  }, [path, queryKey, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
