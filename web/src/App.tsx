import { useEffect, useState } from 'react';
import { IdentityGate } from './identity';
import type { PulseSession } from './identity';
import { sessionFromIdentity } from './identity/fromAcademy';
import { Dashboard } from './dashboard/Dashboard';
import { PulseSkeleton } from './dashboard/components';
import { UNAUTHORIZED_EVENT, demoSessionKey, getCurrentSession, signOutSession, usesLiveApi } from './data/students';

function readDemoSession(): PulseSession | null {
  try {
    const saved = JSON.parse(localStorage.getItem(demoSessionKey) || 'null') as PulseSession | null;
    if (!saved?.id || !saved?.permissions) return null;
    if ((import.meta.env.VITE_STUDENTS_SOURCE ?? 'api') === 'api' && saved.id.startsWith('demo-')) {
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

export default function App() {
  const live = usesLiveApi();
  // Live mode: identity comes only from the API's HttpOnly session cookie
  // (GET /api/v1/session). A role button instead keeps one local preview
  // (manager, mentor, or student) so that sign-in does not need 01Edu.
  const [session, setSession] = useState<PulseSession | null>(() => readDemoSession());
  const [checking, setChecking] = useState(live && !readDemoSession());

  useEffect(() => {
    if (!live) return;
    let active = true;
    getCurrentSession()
      .then(person => { if (active) setSession(person ? sessionFromIdentity(person) : null); })
      .catch(() => { if (active) setSession(null); })
      .finally(() => { if (active) setChecking(false); });
    const onUnauthorized = () => setSession(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => { active = false; window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized); };
  }, [live]);

  const signIn = (next: PulseSession) => {
    const cleanSession = { ...next, permissions: next.permissions.filter(permission => String(permission) !== 'community') };
    const preview = cleanSession.id.startsWith('demo-');
    if (preview) localStorage.setItem(demoSessionKey, JSON.stringify(cleanSession));
    else localStorage.removeItem(demoSessionKey);
    setSession(cleanSession);
  };
  const signOut = () => {
    const preview = session?.id.startsWith('demo-');
    setSession(null);
    localStorage.removeItem(demoSessionKey);
    if (live && !preview) void signOutSession();
  };

  if (checking) return <main className="auth-page" aria-busy="true"><PulseSkeleton label="Checking your session…" variant="auth" /></main>;
  return session
    ? <Dashboard session={session} onSignOut={signOut} onSessionUpdate={signIn} />
    : <IdentityGate lang="en" onSignIn={signIn} />;
}
