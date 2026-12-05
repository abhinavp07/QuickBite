import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { api } from '../api.js';
import { ROLES, ROLE_ORDER } from '../roles.js';

const STORAGE_KEY = 'quickbite.actingAs';
const ActingAsContext = createContext(null);

function groupUsers(response) {
  return ROLE_ORDER.map((role) => {
    const { usersKey, idKey } = ROLES[role];
    const users = (response[usersKey] ?? []).map((u) => ({
      ...u, key: `${role}:${u[idKey]}`, role, id: u[idKey],
    }));
    return { role, users };
  });
}

export function ActingAsProvider({ children }) {
  const [usersByRole, setUsersByRole] = useState([]);
  const [selectedKey, setSelectedKey] = useState(() => localStorage.getItem(STORAGE_KEY));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.get('/users')
      .then((response) => { if (!cancelled) setUsersByRole(groupUsers(response)); })
      .catch((err) => { if (!cancelled) setError(err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [version]);

  const allUsers = useMemo(() => usersByRole.flatMap((g) => g.users), [usersByRole]);

  const user = useMemo(
    () => allUsers.find((u) => u.key === selectedKey) ?? allUsers[0] ?? null,
    [allUsers, selectedKey],
  );

  const setActingAs = useCallback((key) => {
    setSelectedKey(key);
    localStorage.setItem(STORAGE_KEY, key);
  }, []);

  const value = useMemo(() => ({
    user,
    usersByRole,
    setActingAs,
    loading,
    error,
    reload: () => setVersion((v) => v + 1),
  }), [user, usersByRole, setActingAs, loading, error]);

  return <ActingAsContext.Provider value={value}>{children}</ActingAsContext.Provider>;
}

export function useActingAs() {
  const context = useContext(ActingAsContext);
  if (!context) throw new Error('useActingAs must be used inside <ActingAsProvider>.');
  return context;
}
