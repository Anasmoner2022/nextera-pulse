import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  GraduationCap,
  Moon,
  ShieldCheck,
  Sun,
  UsersRound,
} from 'lucide-react';
import { authenticateStoredAccount } from '../accountPersistence.js';
import type { PulseAccount, PulseRole, PulseSession } from './types';
import { identityCopy } from './copy';
import { demoSession } from './defaults';
import { sessionFromIdentity } from './fromAcademy';
import {
  apiConfigured,
  demoSessionKey,
  signInWithAcademyLogin,
  signInWithRole,
} from '../data/students';

export function IdentityGate({
  lang,
  onSignIn,
}: {
  lang: 'en' | 'ar';
  onSignIn: (session: PulseSession) => void;
}) {
  const ar = lang === 'ar';
  const t = identityCopy[lang];
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('pulse-theme') === 'dark' ? 'dark' : 'light',
  );
  const logo =
    theme === 'dark'
      ? '/brand/nextera-wordmark-light.png'
      : '/brand/nextera-wordmark-dark.png';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute('content', theme);
    localStorage.setItem('pulse-theme', theme);
  }, [lang, ar, theme]);

  const [email, setEmail] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const live = apiConfigured();

  const headingId = useId();
  const identifierId = useId();
  const passwordId = useId();
  const passwordWarningId = useId();
  const noticeId = useId();

  useEffect(() => {
    const page = document.querySelector<HTMLElement>('.auth-page');
    if (
      !page ||
      !window.matchMedia('(pointer: fine)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let pointerX = 0;
    let pointerY = 0;
    const move = (event: PointerEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      page.querySelectorAll<HTMLElement>('.magnetic-item').forEach((item) => {
        const rect = item.getBoundingClientRect();
        const dx = pointerX - (rect.left + rect.width / 2);
        const dy = pointerY - (rect.top + rect.height / 2);
        const distance = Math.hypot(dx, dy);
        const radius = 150;
        const pull = distance < radius ? (1 - distance / radius) * 13 : 0;
        item.style.setProperty(
          '--pull-x',
          `${distance ? (dx / distance) * pull : 0}px`,
        );
        item.style.setProperty(
          '--pull-y',
          `${distance ? (dy / distance) * pull : 0}px`,
        );
        item.classList.toggle('is-magnetic', pull > 1);
      });
    };
    const leave = () => {
      page.querySelectorAll<HTMLElement>('.magnetic-item').forEach((item) => {
        item.style.setProperty('--pull-x', '0px');
        item.style.setProperty('--pull-y', '0px');
        item.classList.remove('is-magnetic');
      });
    };
    page.addEventListener('pointermove', move);
    page.addEventListener('pointerleave', leave);
    return () => {
      page.removeEventListener('pointermove', move);
      page.removeEventListener('pointerleave', leave);
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      if (live) {
        const person = await signInWithAcademyLogin(login, password);
        setPassword('');
        onSignIn(sessionFromIdentity(person));
        return;
      }
      const session = await authenticateStoredAccount<PulseAccount>(
        localStorage,
        email,
        password,
      );
      if (!session) {
        setNotice(
          ar
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحين.'
            : 'The email or password is incorrect.',
        );
        return;
      }
      onSignIn(session as PulseSession);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      const liveNotice =
        code === 'INVALID_CREDENTIALS'
          ? ar
            ? 'اسم الدخول أو كلمة المرور غير صحيحة.'
            : 'The 01Edu login or password is incorrect.'
          : code === 'NOT_IN_COHORT'
            ? ar
              ? 'هذا الحساب غير موجود في البيانات المحملة.'
              : 'This 01Edu account is not in the loaded cohort.'
            : code === 'TOO_MANY_ATTEMPTS'
              ? ar
                ? 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'
                : 'Too many sign-in attempts. Wait a few minutes and try again.'
              : code === 'SIGNIN_UNAVAILABLE'
                ? ar
                  ? 'تعذر الوصول إلى تسجيل 01Edu.'
                  : 'The 01Edu sign-in service did not respond.'
                : ar
                  ? 'تعذر تسجيل الدخول. جرّب مرة أخرى.'
                  : 'Could not sign in. Please try again.';
      setNotice(
        live
          ? liveNotice
          : ar
            ? 'تعذر تسجيل الدخول. جرّب مرة أخرى.'
            : 'Could not sign in. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const enterRole = async (role: PulseRole) => {
    if (!live) {
      onSignIn(demoSession(role));
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      localStorage.removeItem(demoSessionKey);
      const person = await signInWithRole(role);
      onSignIn(sessionFromIdentity(person));
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setNotice(
        code === 'NOT_IN_COHORT'
          ? ar
            ? 'لا يوجد حساب 01Edu مزامَن لهذا الدور بعد.'
            : 'No synced 01Edu account has this role yet.'
          : code === 'ROLE_PREVIEW_DISABLED'
            ? ar
              ? 'سجّل الدخول باسم 01Edu وكلمة المرور.'
              : 'Sign in with your 01Edu login and password.'
            : ar
              ? 'تعذر فتح الحساب الحي. تأكد أن الواجهة الخلفية تعمل.'
              : 'Could not open a live account. Check that the API is running.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" dir={ar ? 'rtl' : 'ltr'}>
      <header className="auth-top">
        <div className="auth-brand">
          <img src={logo} alt="Nextera" />
          <span>
            <b>PULSE</b>
            <small>STUDENT SUCCESS</small>
          </span>
        </div>
        <div className="auth-top-actions">
          <button
            type="button"
            className="auth-theme-toggle"
            onClick={() =>
              setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
            }
            aria-label={
              theme === 'dark'
                ? ar
                  ? 'تفعيل الوضع الفاتح'
                  : 'Switch to light mode'
                : ar
                  ? 'تفعيل الوضع الداكن'
                  : 'Switch to dark mode'
            }
            title={
              theme === 'dark'
                ? ar
                  ? 'الوضع الفاتح'
                  : 'Light mode'
                : ar
                  ? 'الوضع الداكن'
                  : 'Dark mode'
            }
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main className="auth-layout">
        <section className="auth-story" aria-label={ar ? 'عن المنصة' : 'Overview'}>
          <span className="auth-kicker">
            <i aria-hidden="true" />
            {ar ? 'منصة نجاح الطلاب' : 'STUDENT SUCCESS PLATFORM'}
          </span>
          <h1>
            {ar
              ? 'كل خطوة في التعلّم لها نبض.'
              : 'Every learning journey has a pulse.'}
          </h1>
          <p>
            {ar
              ? 'تابع التقدم، افهم التحديات، وخلّي الخطوة الجاية أوضح لكل طالب.'
              : 'See progress clearly, understand challenges, and make the next step count.'}
          </p>
          <div
            className="learning-visual"
            aria-hidden="true"
          >
            <svg className="learning-path" viewBox="0 0 440 220" fill="none">
              <path d="M49 145C105 145 103 66 166 66S229 161 286 161 337 94 397 94" />
              <path
                className="path-progress"
                d="M49 145C105 145 103 66 166 66S229 161 286 161 337 94 397 94"
              />
            </svg>
            <div className="learning-console">
              <div className="console-top">
                <i />
                <i />
                <i />
                <span>learning-path.js</span>
              </div>
              <div className="console-code">
                <span>01</span> <b>const</b> journey = <em>[</em>
                <br />
                <span>02</span> &nbsp; <strong>learn</strong>, build, grow
                <br />
                <span>03</span> <em>]</em>;<i className="console-caret" />
              </div>
              <div className="console-progress">
                <i />
              </div>
            </div>
            <div className="path-node node-learn magnetic-item">
              <span>01</span>
              <b>{ar ? 'تعلّم' : 'LEARN'}</b>
            </div>
            <div className="path-node node-build magnetic-item">
              <span>{'</>'}</span>
              <b>{ar ? 'طبّق' : 'BUILD'}</b>
            </div>
            <div className="path-node node-grow magnetic-item">
              <span>↗</span>
              <b>{ar ? 'تقدّم' : 'GROW'}</b>
            </div>
          </div>
        </section>

        <section className="auth-card" aria-labelledby={headingId}>
          <div className="eyebrow">
            {ar ? 'أهلًا بك في Nextera Pulse' : 'WELCOME TO NEXTERA PULSE'}
          </div>
          <h2 id={headingId}>{t.signIn}</h2>
          <p>
            {live
              ? ar
                ? 'سجّل الدخول بنفس اسم الدخول وكلمة المرور في 01Edu.'
                : 'Sign in with the same 01Edu login and password.'
              : t.intro}
          </p>

          <form
            className="auth-form"
            aria-labelledby={headingId}
            aria-describedby={notice ? noticeId : undefined}
            onSubmit={submit}
          >
            {live ? (
              <div className="auth-field">
                <label htmlFor={identifierId}>
                  {ar ? 'اسم الدخول في 01Edu' : '01Edu username'}
                </label>
                <input
                  id={identifierId}
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={login}
                  onChange={(event) => setLogin(event.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="auth-field">
                <label htmlFor={identifierId}>{t.email}</label>
                <input
                  id={identifierId}
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor={passwordId}>{t.password}</label>
              <div className="auth-password-wrap">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-pressed={showPassword}
                  aria-label={
                    showPassword
                      ? ar
                        ? 'إخفاء كلمة المرور'
                        : 'Hide password'
                      : ar
                        ? 'إظهار كلمة المرور'
                        : 'Show password'
                  }
                  aria-describedby={passwordWarningId}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <span id={passwordWarningId} className="visually-hidden">
                {ar
                  ? 'تنبيه: هذا الخيار سيعرض كلمة المرور على الشاشة.'
                  : 'Warning: this will display your password on the screen.'}
              </span>
            </div>

            {notice && (
              <p id={noticeId} className="auth-notice" role="alert">
                {notice}
              </p>
            )}

            <button
              className="primary-button auth-submit"
              type="submit"
              disabled={busy}
            >
              <span>{busy ? (ar ? 'جارٍ الدخول…' : 'Signing in…') : t.continue}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>

          <div className="auth-divider">
            <span>{ar ? 'أو ادخل بدور واحد' : 'OR SIGN IN AS ONE ROLE'}</span>
          </div>

          <div className="demo-actions">
            <button
              type="button"
              onClick={() => enterRole('manager')}
              disabled={busy}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{t.demoManager}</span>
            </button>
            <button
              type="button"
              onClick={() => enterRole('mentor')}
              disabled={busy}
            >
              <UsersRound size={16} aria-hidden="true" />
              <span>{t.demoMentor}</span>
            </button>
            <button
              type="button"
              onClick={() => enterRole('student')}
              disabled={busy}
            >
              <GraduationCap size={16} aria-hidden="true" />
              <span>{t.demoStudent}</span>
            </button>
          </div>

          {!live && (
            <button
              type="button"
              className="google-button"
              onClick={() => setNotice(t.googleNote)}
            >
              <b className="google-g" aria-hidden="true">
                G
              </b>
              <span>{t.google}</span>
            </button>
          )}

          <small className="auth-legal">{t.demoNote}</small>
        </section>
      </main>

      <footer className="auth-footer">
        <span>© 2026 Nextera Pulse</span>
        <span>
          {ar ? 'مدعوم من Nextera × 01 Coding' : 'Powered by Nextera × 01 Coding'}
        </span>
      </footer>
    </div>
  );
}
