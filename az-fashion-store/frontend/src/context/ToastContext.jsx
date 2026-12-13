import { createContext, useCallback, useContext, useState } from 'react';
const Ctx = createContext(null);
export const useToast = () => useContext(Ctx);
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800);
  }, []);
  return <Ctx.Provider value={{ toast }}>{children}
    <div className="toast-wrap" aria-live="polite">{toasts.map(t => <div key={t.id} className={`toast-az ${t.type === 'error' ? 'error' : ''}`}>{t.message}</div>)}</div>
  </Ctx.Provider>;
}
