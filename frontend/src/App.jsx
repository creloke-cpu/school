import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, CalendarDays, CarFront, CheckCircle2, Clock3, Gauge, Home, Mail, MapPin, Plus, ShieldCheck, TrendingUp, UserRound, UsersRound } from 'lucide-react';
import './index.css';

const API_BASE = import.meta.env.VITE_API_URL || '';
const PREVIEW_COUNTER_START = Date.UTC(2026, 10, 16, 18, 11);
const PREVIEW_COUNTER_HOUR = 60 * 60 * 1000;
const PREVIEW_COUNTER_BASE_LESSONS = 895;
const PREVIEW_COUNTER_LESSONS_PER_HOUR = 5;
const PREVIEW_LESSON_PRICE = 45;
const getPreviewTotals = () => {
  const hoursElapsed = Math.max(
    0,
    Math.floor((Date.now() - PREVIEW_COUNTER_START) / PREVIEW_COUNTER_HOUR),
  );
  const lessons = PREVIEW_COUNTER_BASE_LESSONS + hoursElapsed * PREVIEW_COUNTER_LESSONS_PER_HOUR;
  return { lessons, paidToDate: lessons * PREVIEW_LESSON_PRICE };
};
const isPlaceholderName = (name) => !name || ['student', 'instructor'].includes(name.trim().toLowerCase());
const displayIdentity = (name, contact) => isPlaceholderName(name) ? contact : name;

const footerLinks = [
  ['FAQ', '#faq'],
  ['Help Centre', '#help'],
  ['FirstGear Shop', '#shop'],
  ['Terms of Use', '#terms'],
  ['Privacy', '/privacy'],
  ['Cookie Preferences', '#cookies'],
  ['Corporate Information', '#corporate'],
  ['Advert choices', '#advertising'],
];

export default function App() {
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [reviewStep, setReviewStep] = useState(false);
  const [specialOffers, setSpecialOffers] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [dashboard, setDashboard] = useState(false);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [devLink, setDevLink] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  const [isOnline, setIsOnline] = useState(() => window.navigator.onLine);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const contactInputRef = useRef(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setConnectionAttempt((attempt) => attempt + 1);
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOnline) {
      setAuthLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);

    setAuthLoading(true);
    setAuthError('');
    fetch(`${API_BASE}/api/auth/me`, { credentials: 'include', signal: controller.signal })
      .then((response) => {
        if (response.status === 401) {
          setUser(null);
          setDashboard(false);
          return null;
        }
        if (!response.ok) throw new Error('Unable to check your sign-in status.');
        return response.json();
      })
      .then((result) => {
        if (result?.user) {
          setUser(result.user);
          setContact(result.user.contact);
          setDashboard(true);
        }
      })
      .catch(() => {
        if (timedOut) {
          setAuthError('FirstGear is taking too long to respond. Check your internet connection and try again.');
        } else if (!controller.signal.aborted) {
          setAuthError('We could not reach FirstGear. Check your internet connection and try again.');
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted || timedOut) setAuthLoading(false);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [isOnline, connectionAttempt]);

  const continueSignIn = (event) => {
    event.preventDefault();
    if (!contact.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setReviewStep(true);
  };

  const changeContact = () => {
    setDashboard(false);
    setLinkSent(false);
    setReviewStep(false);
    requestAnimationFrame(() => contactInputRef.current?.focus());
  };

  const requestLink = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/request-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ contact }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to send sign-in link.');
      setDevLink(result.devLink || '');
      setLinkSent(true);
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const signOut = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Unable to sign out. Please try again.');
    } catch (error) {
      window.alert(error.message || 'Unable to sign out. Please try again.');
      return;
    }
    setUser(null);
    setDashboard(false);
    setLinkSent(false);
    setReviewStep(false);
  };

  if (!isOnline || (authError && !user)) {
    return (
      <OfflineAppPage
        isOnline={isOnline}
        onRetry={() => setConnectionAttempt((attempt) => attempt + 1)}
      />
    );
  }

  if (dashboard) {
    if (user?.roles?.includes('admin')) {
      return <AdminDashboard contact={contact} user={user} onSignOut={signOut} />;
    }
    if (user?.roles?.includes('instructor')) {
      return <InstructorDashboard contact={contact} user={user} onSignOut={signOut} />;
    }
    return <StudentDashboard contact={contact} onSignOut={signOut} />;
  }

  if (!showLogin) return <LandingPage onSignIn={() => setShowLogin(true)} />;

  return (
    <main className="page login-page">
      <header className="header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
      </header>

      <section className="login-card" aria-labelledby="login-title">
        {linkSent ? (
          <section aria-labelledby="link-title">
            <h1 id="link-title">Tap the sign-in link</h1>
            <p className="intro">
              We sent a one-time sign-in link to the contact below. Simply tap
              the link to continue.
            </p>
            <div className="review-contact-row">
              <p className="review-contact">{contact}</p>
              <button className="change-link" type="button" onClick={changeContact}>
                Change
              </button>
            </div>
            <p className="resend-copy">
              Didn&apos;t get a link? Check your spam or messages, then{' '}
              <button
                className="inline-link"
                type="button"
                onClick={() => setResendMessage('A new link has been sent.')}
              >
                resend it
              </button>
              .
            </p>
            {resendMessage && <p className="resend-message">{resendMessage}</p>}
            {devLink && <a className="continue-button dev-link" href={devLink}>Open sign-in link</a>}
            <button className="secondary-button" type="button" onClick={() => setHelpOpen(true)}>
              Get help
            </button>
          </section>
        ) : !reviewStep ? (
          <>
            <h1 id="login-title">Enter your info to sign in</h1>
            <p className="intro">Or get started with a new account.</p>

            <form onSubmit={continueSignIn} noValidate>
              <label htmlFor="contact">Email address</label>
              <input
                id="contact"
                ref={contactInputRef}
                name="contact"
                type="email"
                autoComplete="email"
                value={contact}
                onChange={(event) => {
                  setContact(event.target.value);
                  setError('');
                }}
                aria-describedby={error ? 'form-error' : undefined}
                aria-invalid={Boolean(error)}
              />
              {error && <p id="form-error" className="form-error">{error}</p>}
              <button className="continue-button" type="submit">Continue</button>
            </form>
          </>
        ) : (
          <section aria-labelledby="review-title">
            <h1 id="review-title">Review to continue</h1>
            <p className="intro">Check your details before continuing.</p>
            <div className="review-contact-row">
              <p className="review-contact">{contact}</p>
              <button
                className="change-link"
                type="button"
                onClick={changeContact}
              >
                Change
              </button>
            </div>
            <label className="offers-option">
              <input
                type="checkbox"
                checked={specialOffers}
                onChange={(event) => setSpecialOffers(event.target.checked)}
              />
              <span>Please do not email me FirstGear special offers</span>
            </label>
            <button className="continue-button" type="button" onClick={requestLink} disabled={authLoading}>
              Continue
            </button>
            {authError && <p className="form-error">{authError}</p>}
          </section>
        )}

        <button
          className="help-toggle"
          type="button"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen(!helpOpen)}
        >
          Need help? <span className={helpOpen ? 'arrow open' : 'arrow'}>›</span>
        </button>
        {helpOpen && (
          <div className="help-panel">
            <p>Visit the Help Centre for answers about signing in, accounts, and billing.</p>
            <a href="#help">Go to Help Centre</a>
          </div>
        )}
      </section>

      <footer className="footer">
        <p>Questions? Call <a href="tel:+447512623380">+44 7512 623380</a></p>
        <nav aria-label="Footer links">
          {footerLinks.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>
          ))}
        </nav>
      </footer>
    </main>
  );
}

function LandingPage({ onSignIn }) {
  const [targetLessons, setTargetLessons] = useState(() => getPreviewTotals().lessons);
  const [displayedLessons, setDisplayedLessons] = useState(PREVIEW_COUNTER_BASE_LESSONS);

  useEffect(() => {
    const updateTarget = () => setTargetLessons(getPreviewTotals().lessons);
    const hoursElapsed = Math.max(
      0,
      Math.floor((Date.now() - PREVIEW_COUNTER_START) / PREVIEW_COUNTER_HOUR),
    );
    const nextUpdateAt = PREVIEW_COUNTER_START + (hoursElapsed + 1) * PREVIEW_COUNTER_HOUR;
    let intervalId;
    const timeoutId = window.setTimeout(() => {
      updateTarget();
      intervalId = window.setInterval(updateTarget, PREVIEW_COUNTER_HOUR);
    }, Math.max(0, nextUpdateAt - Date.now()));

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (displayedLessons >= targetLessons) return undefined;

    const timeoutId = window.setTimeout(() => {
      setDisplayedLessons((count) => Math.min(count + 1, targetLessons));
    }, 1000);
    return () => window.clearTimeout(timeoutId);
  }, [displayedLessons, targetLessons]);

  return (
    <main className="landing-page">
      <header className="landing-header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
        <button className="landing-signin" type="button" onClick={onSignIn}>Sign in</button>
      </header>
      <section className="landing-hero">
        <div>
          <p className="eyebrow"><CarFront size={17} aria-hidden="true" /> UK DRIVING SCHOOL</p>
          <h1>Learn to drive with confidence.</h1>
          <p className="landing-lede">Friendly, practical lessons with qualified instructors across the UK. Book your next step towards the open road.</p>
          <div className="landing-actions">
            <button className="continue-button" type="button" onClick={onSignIn}>Sign up / sign in</button>
            <a className="secondary-button" href="#lessons">Explore lessons</a>
          </div>
        </div>
        <div className="landing-price-card">
          <span className="eyebrow"><Gauge size={17} aria-hidden="true" /> POPULAR LESSON</span>
          <strong>£45</strong>
          <span>per hour</span>
          <small>60-minute practical driving lesson</small>
          <div className="road-lines" aria-hidden="true"><i /><i /><i /></div>
        </div>
      </section>
      <section className="landing-stats" id="lessons">
        <article><Clock3 size={25} aria-hidden="true" /><strong>£45/hr</strong><span>Clear, simple pricing</span></article>
        <article><ShieldCheck size={25} aria-hidden="true" /><strong>1-to-1</strong><span>Personal instructor support</span></article>
        <article><MapPin size={25} aria-hidden="true" /><strong>UK-wide</strong><span>Lessons built around you</span></article>
      </section>
      <section className="landing-preview">
        <div className="preview-copy">
          <p className="eyebrow"><CalendarDays size={17} aria-hidden="true" /> YOUR PROGRESS, AT A GLANCE</p>
          <h2>Every lesson, next step, and milestone in one calm place.</h2>
          <p>FirstGear keeps your driving journey simple: book lessons, see your schedule, and stay connected with your instructor.</p>
          <div className="preview-checks"><span><CheckCircle2 size={17} /> Easy lesson booking</span><span><CheckCircle2 size={17} /> Progress you can see</span></div>
        </div>
        <div className="app-screenshot" aria-label="Preview of the FirstGear student dashboard">
          <div className="screenshot-top"><span className="mini-logo">FIRSTGEAR</span><span className="avatar-dot">S</span></div>
          <div className="screenshot-greeting"><small>YOUR NEXT LESSON</small><strong>Behind-the-wheel</strong><span>Thursday · 10:00 · 60 minutes</span></div>
          <div className="screenshot-grid"><div><small>PROGRESS</small><strong>68%</strong><span className="progress-bar"><i /></span></div><div><small>PAID TO DATE</small><strong>£{(displayedLessons * PREVIEW_LESSON_PRICE).toLocaleString('en-GB')}</strong><span>{displayedLessons.toLocaleString('en-GB')} lessons</span></div></div>
          <div className="screenshot-row"><CalendarDays size={17} /><span>View your full schedule</span><b>›</b></div>
        </div>
      </section>
      <section className="landing-info">
        <p className="eyebrow">WHY FIRSTGEAR</p>
        <h2>Everything you need to become a safer, more confident driver.</h2>
        <div className="landing-cards">
          <article><div className="feature-icon"><ShieldCheck size={22} /></div><h3>Qualified instructors</h3><p>Learn with experienced driving instructors who make every lesson practical and encouraging.</p></article>
          <article><div className="feature-icon"><CalendarDays size={22} /></div><h3>Flexible scheduling</h3><p>Find lesson times that fit around work, study, and everyday life.</p></article>
          <article><div className="feature-icon"><Gauge size={22} /></div><h3>Track your progress</h3><p>See your upcoming lessons, completed practice, and next milestones in one place.</p></article>
        </div>
      </section>
      <footer className="footer landing-footer">
        <p>Questions? Call <a href="tel:+447512623380">+44 7512 623380</a></p>
        <p>Ready to get started? <button className="inline-link" type="button" onClick={onSignIn}>Create your account</button></p>
        <nav aria-label="Footer links">
          {footerLinks.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>
          ))}
        </nav>
      </footer>
    </main>
  );
}

function OfflineAppPage({ isOnline, onRetry }) {
  const [activeSection, setActiveSection] = useState('home');
  const sections = [
    { id: 'home', label: 'Home', title: 'Your driving dashboard', icon: Home },
    { id: 'lessons', label: 'Lessons', title: 'Your lessons', icon: BookOpen },
    { id: 'progress', label: 'Progress', title: 'Your progress', icon: TrendingUp },
    { id: 'account', label: 'Account', title: 'Your account', icon: UserRound },
  ];
  const currentSection = sections.find((section) => section.id === activeSection);

  return (
    <main className="offline-app">
      <header className="offline-header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
        <span className="offline-status"><i aria-hidden="true" /> App mode</span>
      </header>
      <nav className="offline-menu" aria-label="Main navigation">
        {sections.map((section) => (
          <button
            className={activeSection === section.id ? 'active' : ''}
            type="button"
            key={section.id}
            onClick={() => setActiveSection(section.id)}
          >
            {section.label}
          </button>
        ))}
      </nav>
      <section className="offline-content" aria-live="polite">
        <div className="offline-alert" role="status">
          <span className="offline-alert-icon" aria-hidden="true">!</span>
          <div>
            <strong>{isOnline ? 'FirstGear is temporarily unavailable' : "You're offline"}</strong>
            <p>
              {isOnline
                ? 'Check your internet connection and try again.'
                : 'Connect to the internet to sign in and load your latest information.'}
            </p>
          </div>
          <button type="button" onClick={onRetry}>Try again</button>
        </div>
        <div className="offline-heading">
          <p className="eyebrow">FIRSTGEAR APP</p>
          <h1>{currentSection.title}</h1>
          <p>Your app menu is ready. Your account information will appear when you reconnect.</p>
        </div>
        <div className="offline-wireframe" aria-label={`${currentSection.label} screen preview`}>
          <div className="offline-wireframe-banner">
            <span className="wireframe-line wireframe-line-short" />
            <span className="wireframe-line wireframe-line-long" />
            <span className="wireframe-block" />
          </div>
          <div className="offline-wireframe-grid">
            <div className="offline-wireframe-card">
              <span className="wireframe-line wireframe-line-short" />
              <span className="wireframe-value" />
              <span className="wireframe-line" />
            </div>
            <div className="offline-wireframe-card">
              <span className="wireframe-line wireframe-line-short" />
              <span className="wireframe-value" />
              <span className="wireframe-line" />
            </div>
          </div>
          <div className="offline-wireframe-row">
            <span className="wireframe-dot" />
            <span className="wireframe-line wireframe-line-long" />
            <span className="wireframe-line wireframe-line-short" />
          </div>
          <div className="offline-wireframe-row">
            <span className="wireframe-dot" />
            <span className="wireframe-line wireframe-line-long" />
            <span className="wireframe-line wireframe-line-short" />
          </div>
        </div>
      </section>
      <nav className="offline-bottom-menu" aria-label="App navigation">
        {sections.map((section) => (
          <button
            className={activeSection === section.id ? 'active' : ''}
            type="button"
            key={section.id}
            onClick={() => setActiveSection(section.id)}
          >
            <section.icon size={20} strokeWidth={2} aria-hidden="true" />
            <small>{section.label}</small>
          </button>
        ))}
      </nav>
    </main>
  );
}

function AdminDashboard({ contact, user, onSignOut }) {
  const [applications, setApplications] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [unassignedBookings, setUnassignedBookings] = useState([]);
  const [approvedInstructors, setApprovedInstructors] = useState([]);
  const [lessonTypes, setLessonTypes] = useState([]);
  const [submittedPayments, setSubmittedPayments] = useState([]);
  const [studentActivity, setStudentActivity] = useState({ summary: {}, bookings: [] });
  const [activeSection, setActiveSection] = useState('overview');
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef(null);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountRoleFilter, setAccountRoleFilter] = useState('all');
  const [accountApprovalFilter, setAccountApprovalFilter] = useState('all');
  const [accountPage, setAccountPage] = useState(1);
  const accountPageSize = 8;
  const [newLessonType, setNewLessonType] = useState({ name: '', description: '', duration_minutes: 120, price_cents: 9000 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const loadApplications = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/admin/instructor-applications`, { credentials: 'include' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load instructor applications.');
      setApplications(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };
  const loadAccounts = async () => {
    const response = await fetch(`${API_BASE}/api/admin/users`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load accounts.');
    setAccounts(result);
  };
  const loadUnassignedBookings = async () => {
    const response = await fetch(`${API_BASE}/api/admin/unassigned-bookings`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load booking requests.');
    setUnassignedBookings(result);
  };
  const loadApprovedInstructors = async () => {
    const response = await fetch(`${API_BASE}/api/admin/instructors`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load approved instructors.');
    setApprovedInstructors(result);
  };
  const loadLessonTypes = async () => {
    const response = await fetch(`${API_BASE}/api/admin/lesson-types`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load lesson options.');
    setLessonTypes(result);
  };
  const loadSubmittedPayments = async () => {
    const response = await fetch(`${API_BASE}/api/admin/payments`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load submitted payments.');
    setSubmittedPayments(result);
  };
  const loadStudentActivity = async () => {
    const response = await fetch(`${API_BASE}/api/admin/activity`, { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load student activity.');
    setStudentActivity(result);
  };
  useEffect(() => {
    Promise.all([loadApplications(), loadAccounts(), loadUnassignedBookings(), loadApprovedInstructors(), loadLessonTypes(), loadSubmittedPayments(), loadStudentActivity()]).catch((requestError) => setError(requestError.message));
  }, []);
  useEffect(() => {
    const closeMenu = (event) => {
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target)) setAdminMenuOpen(false);
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);
  const decide = async (id, approval_status) => {
    setError('');
    const response = await fetch(`${API_BASE}/api/admin/instructor-applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ approval_status }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to update application.');
      return;
    }
    await Promise.all([loadApplications(), loadAccounts()]);
  };
  const changeRole = async (id, role) => {
    setError('');
    const response = await fetch(`${API_BASE}/api/admin/users/${id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to update account role.');
      return;
    }
    loadAccounts();
  };
  const changeApproval = async (id, approval_status) => {
    const response = await fetch(`${API_BASE}/api/admin/users/${id}/approval`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ approval_status }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to update student approval.');
      return;
    }
    loadAccounts();
  };
  const changeAccountActive = async (id, active) => {
    const response = await fetch(`${API_BASE}/api/admin/users/${id}/active`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ active }),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to update account access.');
      return;
    }
    setAccounts((current) => current.map((account) => account.id === id ? { ...account, active: result.active } : account));
  };
  const assignBooking = async (id, instructor_id) => {
    if (!instructor_id) {
      setError('Choose an approved instructor before assigning this booking.');
      return;
    }
    const response = await fetch(`${API_BASE}/api/admin/bookings/${id}/assign`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ instructor_id: Number(instructor_id) }) });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to assign booking.');
      return;
    }
    await Promise.all([loadUnassignedBookings(), loadStudentActivity()]);
  };
  const updateLessonType = async (lessonType) => {
    const response = await fetch(`${API_BASE}/api/admin/lesson-types/${lessonType.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(lessonType),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to update lesson option.');
      return;
    }
    setLessonTypes((current) => current.map((item) => item.id === result.id ? result : item));
  };
  const createLessonType = async (event) => {
    event.preventDefault();
    const response = await fetch(`${API_BASE}/api/admin/lesson-types`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(newLessonType),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to create lesson option.');
      return;
    }
    setLessonTypes((current) => [result, ...current]);
    setNewLessonType({ name: '', description: '', duration_minutes: 120, price_cents: 9000 });
  };
  const approvePayment = async (id) => {
    const response = await fetch(`${API_BASE}/api/payments/${id}/approve`, { method: 'PATCH', credentials: 'include' });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || 'Unable to approve payment.');
      return;
    }
    loadSubmittedPayments();
    loadStudentActivity();
  };
  const pending = applications.filter((application) => application.approval_status === 'pending');
  const filteredAccounts = accounts.filter((account) => {
    const query = accountSearch.trim().toLowerCase();
    const matchesSearch = !query || `${account.display_name} ${account.contact}`.toLowerCase().includes(query);
    const role = account.roles.includes('admin') ? 'admin' : account.roles.includes('instructor') ? 'instructor' : 'student';
    const matchesRole = accountRoleFilter === 'all' || role === accountRoleFilter;
    const matchesApproval = accountApprovalFilter === 'all' || account.student_approval_status === accountApprovalFilter;
    return matchesSearch && matchesRole && matchesApproval;
  });
  const accountPageCount = Math.max(1, Math.ceil(filteredAccounts.length / accountPageSize));
  const visibleAccounts = filteredAccounts.slice((accountPage - 1) * accountPageSize, accountPage * accountPageSize);
  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
        <nav className="admin-nav" aria-label="Superadmin navigation">
          {[['overview', 'Overview'], ['applications', 'Instructor applications'], ['accounts', 'Accounts'], ['lessons', 'Lesson options'], ['payments', 'Payments'], ['bookings', 'Booking requests']].map(([section, label]) => <button className={activeSection === section ? 'active' : ''} type="button" key={section} onClick={() => setActiveSection(section)}>{label}</button>)}
        </nav>
        <div className="profile-actions admin-profile-actions" ref={adminMenuRef}>
          <button className="user-menu-button" type="button" aria-label="Open superadmin profile menu" aria-expanded={adminMenuOpen} onClick={() => setAdminMenuOpen(!adminMenuOpen)}>
            <span className="user-avatar">A</span><span className="burger-icon"><i /><i /><i /></span>
          </button>
          {adminMenuOpen && <div className="user-menu"><strong>Superadmin</strong><span>{contact}</span><button type="button" onClick={() => setAdminMenuOpen(false)}>Profile</button><button type="button" onClick={onSignOut}>Sign out</button></div>}
        </div>
      </header>
      <section className="dashboard-content">
        <p className="eyebrow">SUPERADMIN</p>
        <h1>{activeSection === 'overview' ? 'Management overview' : activeSection === 'applications' ? 'Instructor applications' : activeSection === 'accounts' ? 'Account management' : activeSection === 'lessons' ? 'Lesson options' : activeSection === 'payments' ? 'Payment review' : 'Booking requests'}</h1>
        <p className="view-intro">{activeSection === 'overview' ? 'Monitor student activity, bookings, and management fees.' : 'Use the navigation above to manage this area of FirstGear.'}</p>
        {activeSection === 'overview' && <NotificationsPanel />}
        {activeSection === 'overview' && <div className="stats-grid"><div><strong>{pending.length}</strong><span>Pending review</span></div><div><strong>{applications.filter((application) => application.approval_status === 'approved').length}</strong><span>Approved instructors</span></div><div><strong>{applications.length}</strong><span>Total applications</span></div></div>}
        {activeSection === 'overview' && <section className="dashboard-panel admin-applications">
          <div className="panel-heading"><div><p className="eyebrow">STUDENT ACTIVITY</p><h2>Booking and fee overview</h2></div><button className="text-button" type="button" onClick={loadStudentActivity}>Refresh</button></div>
          <div className="stats-grid activity-stats"><div><strong>{studentActivity.summary.active_students || 0}</strong><span>Active students</span></div><div><strong>{studentActivity.summary.total_bookings || 0}</strong><span>Total bookings</span></div><div><strong>{studentActivity.summary.unconfirmed_bookings || 0}</strong><span>Unconfirmed</span></div><div><strong>{studentActivity.summary.confirmed_bookings || 0}</strong><span>Confirmed</span></div><div><strong>{studentActivity.summary.instructor_taken_bookings || 0}</strong><span>Taken by instructor</span></div><div><strong>£{((studentActivity.summary.management_fees_cents || 0) / 100).toFixed(2)}</strong><span>Paid management fees</span></div></div>
          <p className="muted">Each new student booking includes a £1.00 management fee in the payment total. This is recorded here for reconciliation.</p>
          <div className="activity-table"><div className="activity-table-head"><span>Student</span><span>Lesson</span><span>Instructor</span><span>Booking</span><span>Payment</span><span>Fee</span></div>{studentActivity.bookings.length ? studentActivity.bookings.map((booking) => <div className="activity-table-row" key={booking.id}><span><strong>{booking.student_name}</strong><small>{booking.student_contact}</small></span><span>{booking.lesson_type}<small>{new Date(booking.starts_at).toLocaleString()}</small></span><span>{booking.instructor_name || 'Not taken'}</span><span className={`status-pill status-${booking.status}`}>{booking.status}</span><span className={`status-pill status-${booking.payment_status || 'pending'}`}>{booking.payment_status || 'pending'}</span><span>£{((booking.management_fee_cents || 0) / 100).toFixed(2)}</span></div>) : <p className="muted">No student bookings yet.</p>}</div>
        </section>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {activeSection === 'applications' && <section className="dashboard-panel admin-applications">
          <div className="panel-heading"><div><p className="eyebrow">APPLICATIONS</p><h2>Instructor applications</h2></div><button className="text-button" type="button" onClick={loadApplications}>Refresh</button></div>
          {loading ? <p className="muted">Loading applications...</p> : applications.length === 0 ? <p className="muted">No instructor applications yet.</p> : applications.map((application) => (
            <article className="application-row" key={application.id}>
              <div><strong>{application.display_name}</strong><span>{application.contact}</span><small>Licence: {application.license_number || 'Not provided'}</small>{application.bio && <p>{application.bio}</p>}</div>
              <div className="application-status"><span className={`status-pill ${application.approval_status}`}>{application.approval_status}</span>{application.approval_status === 'pending' && <div><button className="book-button compact" type="button" onClick={() => decide(application.id, 'approved')}>Approve</button><button className="text-button" type="button" onClick={() => decide(application.id, 'rejected')}>Reject</button></div>}</div>
            </article>
          ))}
        </section>}
        {activeSection === 'accounts' && <section className="dashboard-panel admin-applications admin-accounts">
          <div className="panel-heading"><div><p className="eyebrow">ACCOUNT MANAGEMENT</p><h2>Upgrade or downgrade accounts</h2></div><button className="text-button" type="button" onClick={loadAccounts}>Refresh</button></div>
          <div className="account-toolbar">
            <label className="search-field" htmlFor="account-search"><span>⌕</span><input id="account-search" type="search" placeholder="Search name or email" value={accountSearch} onChange={(event) => { setAccountSearch(event.target.value); setAccountPage(1); }} /></label>
            <select value={accountRoleFilter} onChange={(event) => { setAccountRoleFilter(event.target.value); setAccountPage(1); }} aria-label="Filter accounts by role"><option value="all">All roles</option><option value="student">Students</option><option value="instructor">Instructors</option><option value="admin">Admins</option></select>
            <select value={accountApprovalFilter} onChange={(event) => { setAccountApprovalFilter(event.target.value); setAccountPage(1); }} aria-label="Filter students by approval"><option value="all">All approval states</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
            <span className="muted">{filteredAccounts.length} account{filteredAccounts.length === 1 ? '' : 's'}</span>
          </div>
          {accounts.length === 0 ? <p className="muted">No accounts found.</p> : filteredAccounts.length === 0 ? <p className="muted">No accounts match your filters.</p> : visibleAccounts.map((account) => (
            <article className="application-row account-row" key={account.id}>
              <div><strong>{account.display_name}</strong><span>{account.contact}</span><small>Joined {new Date(account.created_at).toLocaleDateString()}</small></div>
              <div className="account-controls">
                <span className={`status-pill ${account.active ? 'approved' : 'rejected'}`}>{account.active ? 'Active' : 'Turned off'}</span>
                <div className="account-selects">
                  <label>Role<select value={account.roles.includes('admin') ? 'admin' : account.roles.includes('instructor') ? 'instructor' : 'student'} disabled={account.id === user.id} onChange={(event) => changeRole(account.id, event.target.value)} aria-label={`Change role for ${account.contact}`}><option value="student">Student</option><option value="instructor">Instructor</option><option value="admin">Admin</option></select></label>
                  {account.roles.includes('student') && <label>Approval<select value={account.student_approval_status} onChange={(event) => changeApproval(account.id, event.target.value)} aria-label={`Change student approval for ${account.contact}`}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>}
                </div>
                <button className="account-access-button" type="button" disabled={account.id === user.id} onClick={() => changeAccountActive(account.id, !account.active)}>{account.active ? 'Turn off' : 'Turn on'}</button>
              </div>
            </article>
          ))}
          {filteredAccounts.length > 0 && <div className="pagination account-pagination"><button type="button" disabled={accountPage === 1} onClick={() => setAccountPage(accountPage - 1)}>Previous</button><span>Page {accountPage} of {accountPageCount}</span><button type="button" disabled={accountPage === accountPageCount} onClick={() => setAccountPage(accountPage + 1)}>Next</button></div>}
        </section>}
        {activeSection === 'lessons' && <section className="dashboard-panel admin-applications">
          <div className="panel-heading"><div><p className="eyebrow">LESSON OPTIONS</p><h2>Manage lesson prices</h2></div><button className="text-button" type="button" onClick={loadLessonTypes}>Refresh</button></div>
          <p className="muted">These options appear in student booking. The default extended lesson is 2 hours for £90.</p>
          <form className="profile-form" onSubmit={createLessonType}>
            <label htmlFor="new-lesson-name">New lesson name</label>
            <input id="new-lesson-name" value={newLessonType.name} onChange={(event) => setNewLessonType({ ...newLessonType, name: event.target.value })} placeholder="e.g. Motorway practice" required />
            <label htmlFor="new-lesson-description">Description</label>
            <input id="new-lesson-description" value={newLessonType.description} onChange={(event) => setNewLessonType({ ...newLessonType, description: event.target.value })} />
            <div className="form-row"><label htmlFor="new-lesson-duration">Minutes<input id="new-lesson-duration" type="number" min="1" value={newLessonType.duration_minutes} onChange={(event) => setNewLessonType({ ...newLessonType, duration_minutes: Number(event.target.value) })} required /></label><label htmlFor="new-lesson-price">Price £<input id="new-lesson-price" type="number" min="0" step="0.01" value={(newLessonType.price_cents / 100).toFixed(2)} onChange={(event) => setNewLessonType({ ...newLessonType, price_cents: Math.round(Number(event.target.value) * 100) })} required /></label></div>
            <button className="book-button compact" type="submit">Add lesson option</button>
          </form>
          {lessonTypes.map((lessonType) => <div className="application-row" key={lessonType.id}>
            <div className="lesson-type-editor"><input aria-label="Lesson name" value={lessonType.name} onChange={(event) => setLessonTypes((current) => current.map((item) => item.id === lessonType.id ? { ...item, name: event.target.value } : item))} /><div><label>Minutes <input type="number" min="1" value={lessonType.duration_minutes} onChange={(event) => setLessonTypes((current) => current.map((item) => item.id === lessonType.id ? { ...item, duration_minutes: Number(event.target.value) } : item))} /></label><label>Price £ <input type="number" min="0" step="0.01" value={(lessonType.price_cents / 100).toFixed(2)} onChange={(event) => setLessonTypes((current) => current.map((item) => item.id === lessonType.id ? { ...item, price_cents: Math.round(Number(event.target.value) * 100) } : item))} /></label></div></div>
            <div className="account-role-control"><span className={`status-pill ${lessonType.active ? 'approved' : 'rejected'}`}>{lessonType.active ? 'Active' : 'Hidden'}</span><button className="book-button compact" type="button" onClick={() => updateLessonType(lessonType)}>Save</button><button className="text-button" type="button" onClick={() => updateLessonType({ ...lessonType, active: !lessonType.active })}>{lessonType.active ? 'Hide' : 'Enable'}</button></div>
          </div>)}
        </section>}
        {activeSection === 'payments' && <section className="dashboard-panel admin-applications">
          <div className="panel-heading"><div><p className="eyebrow">PAYMENT REVIEW</p><h2>Submitted bank references</h2></div><button className="text-button" type="button" onClick={loadSubmittedPayments}>Refresh</button></div>
          {submittedPayments.length ? submittedPayments.map((payment) => <div className="application-row" key={payment.id}><div><strong>{payment.student_name}</strong><span>{payment.lesson_type} · £{(payment.amount_cents / 100).toFixed(2)}</span><small>Reference: {payment.provider_reference}</small></div><button className="book-button compact" type="button" onClick={() => approvePayment(payment.id)}>Approve payment</button></div>) : <p className="muted">No submitted payments need review.</p>}
        </section>}
        {activeSection === 'bookings' && <section className="dashboard-panel admin-applications admin-accounts">
          <div className="panel-heading"><div><p className="eyebrow">BOOKING REQUESTS</p><h2>Unassigned student bookings</h2></div><button className="text-button" type="button" onClick={() => Promise.all([loadUnassignedBookings(), loadApprovedInstructors()])}>Refresh</button></div>
          <p className="muted">Only approved instructors are available for assignment. Superadmin accounts are not assignable.</p>
          {unassignedBookings.length === 0 ? <p className="muted">No unassigned booking requests.</p> : unassignedBookings.map((booking) => (
            <article className={`application-row${booking.student_is_instructor ? ' booking-student-instructor' : ''}`} key={booking.id}>
              <div><strong>{booking.student_name}</strong><span>{booking.student_contact}</span><small>{booking.lesson_type} · {new Date(booking.starts_at).toLocaleString()}</small>{booking.student_is_instructor && <p className="booking-alert" role="alert">This student is now an instructor and cannot be assigned to an instructor.</p>}</div>
              <div className="booking-assignment-control"><select disabled={booking.student_is_instructor} defaultValue="" aria-label={`Choose instructor for ${booking.student_name}`}><option value="" disabled>Choose instructor</option>{approvedInstructors.map((instructor) => <option key={instructor.id} value={instructor.id}>{instructor.display_name}</option>)}</select><button className="book-button compact" type="button" disabled={booking.student_is_instructor} onClick={(event) => assignBooking(booking.id, event.currentTarget.previousElementSibling.value)}>Assign to instructor</button></div>
            </article>
          ))}
        </section>}
      </section>
      <PortalFooter />
    </main>
  );
}

function PortalFooter() {
  return (
    <footer className="portal-footer">
      <p>Questions? Call <a href="tel:+447512623380">+44 7512 623380</a></p>
      <nav aria-label="Footer links">
        {footerLinks.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>)}
      </nav>
    </footer>
  );
}

function useInbox() {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const response = await fetch(`${API_BASE}/api/notifications`, { credentials: 'include' });
    if (!response.ok) throw new Error('Unable to load your inbox.');
    const result = await response.json();
    setNotifications(result);
    setError('');
    return result;
  }, []);

  useEffect(() => {
    const update = () => refresh().catch((err) => setError(err.message));
    update();
    const timer = window.setInterval(update, 15000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [refresh]);

  const show = async () => {
    setOpen(true);
    setLoading(true);
    setError('');
    try {
      const current = await refresh();
      const ids = current.filter((notification) => !notification.read_at).map((notification) => notification.id);
      if (ids.length) {
        const response = await fetch(`${API_BASE}/api/notifications/read`, {
          method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        });
        if (!response.ok) throw new Error('Unable to mark inbox updates as read.');
        await refresh();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  return { notifications, open, loading, error, show, close: () => setOpen(false) };
}

function InboxButton({ inbox }) {
  const unread = inbox.notifications.filter((notification) => !notification.read_at).length;
  return <button className="inbox-button" type="button" onClick={inbox.show} aria-label={unread ? `Open inbox, ${unread} unread` : 'Open inbox'}>
    <Mail size={22} aria-hidden="true" />
    {unread > 0 && <span className="inbox-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
  </button>;
}

function InboxItem({ notification }) {
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [recipients, setRecipients] = useState([]);
  const [recipientId, setRecipientId] = useState('');
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  const openReply = async () => {
    setStatus('');
    setError('');
    setReplying(true);
    if (notification.sender_id) return;
    setLoadingRecipients(true);
    try {
      const response = await fetch(`${API_BASE}/api/notifications/${notification.id}/reply-recipients`, { credentials: 'include' });
      if (!response.ok) throw new Error('Unable to load recipients.');
      setRecipients(await response.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingRecipients(false);
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    setSending(true);
    setStatus('');
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/notifications/${notification.id}/reply`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: reply,
          ...(!notification.sender_id && recipientId ? { recipient_id: Number(recipientId) } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to send your reply.');
      setReply('');
      setReplying(false);
      setStatus('Reply sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return <div className="notification-item">
    <strong>{notification.title}</strong><p>{notification.message}</p><span>{new Date(notification.created_at).toLocaleString()}</span>
    {(notification.sender_id || notification.title.startsWith('Message from ')) && !replying && <button className="text-button inbox-reply-button" type="button" onClick={openReply}>Reply</button>}
    {replying && <form className="message-form inbox-reply-form" onSubmit={sendReply}>
      {!notification.sender_id && <>
        <p className="muted">The sender of this older message was not recorded. Choose who should receive your reply.</p>
        <label htmlFor={`recipient-${notification.id}`}>Choose the recipient for this older message</label>
        <select id={`recipient-${notification.id}`} value={recipientId} onChange={(event) => setRecipientId(event.target.value)} required disabled={loadingRecipients || !recipients.length}>
          <option value="">{loadingRecipients ? 'Loading recipients...' : 'Select a recipient'}</option>
          {recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.display_name} (lesson {new Date(recipient.latest_lesson).toLocaleDateString('en-GB')})</option>)}
        </select>
        {!loadingRecipients && !error && !recipients.length && <p className="muted">No connected recipients found. Ask them to send a new message.</p>}
      </>}
      <label htmlFor={`reply-${notification.id}`}>Your reply</label>
      <textarea id={`reply-${notification.id}`} value={reply} onChange={(event) => setReply(event.target.value)} maxLength={2000} required />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div><button className="book-button compact" type="submit" disabled={sending || (!notification.sender_id && (!recipientId || loadingRecipients))}>{sending ? 'Sending...' : 'Send reply'}</button> <button className="text-button" type="button" onClick={() => { setReplying(false); setError(''); }} disabled={sending}>Cancel</button></div>
    </form>}
    {status && <p className="form-success" role="status">{status}</p>}
  </div>;
}

function InboxDialog({ inbox }) {
  if (!inbox.open) return null;
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) inbox.close(); }}>
    <section className="dashboard-panel detail-view message-dialog inbox-dialog" role="dialog" aria-modal="true" aria-labelledby="inbox-title">
      <div className="panel-heading"><div><p className="eyebrow">FIRSTGEAR</p><h2 id="inbox-title">Inbox</h2></div><button className="dialog-close" type="button" onClick={inbox.close} aria-label="Close inbox">×</button></div>
      {inbox.loading && <p className="muted" role="status">Loading inbox...</p>}
      {inbox.error && <p className="form-error" role="alert">{inbox.error} <button className="text-button" type="button" onClick={inbox.show}>Try again</button></p>}
      <div className="detail-list">{inbox.notifications.length ? inbox.notifications.map((notification) => <InboxItem notification={notification} key={notification.id} />) : !inbox.loading && !inbox.error && <p className="muted">Your inbox is empty.</p>}</div>
    </section>
  </div>;
}

function NotificationsPanel() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState([]);
  const supported = /Android/i.test(navigator.userAgent) && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const loadNotifications = async () => {
    const response = await fetch(`${API_BASE}/api/notifications`, { credentials: 'include' });
    if (!response.ok) throw new Error('Unable to load notifications.');
    setNotifications((await response.json()).slice(0, 10));
  };
  const register = async (subscription) => {
    const response = await fetch(`${API_BASE}/api/push/subscriptions`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription.toJSON()),
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || 'Unable to enable push notifications.');
    }
  };
  useEffect(() => {
    loadNotifications().catch((err) => setError(err.message));
    if (!supported) return;
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => registration.pushManager.getSubscription())
      .then(async (subscription) => {
        if (subscription && Notification.permission === 'granted') {
          await register(subscription);
          setEnabled(true);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      if (!enabled && await Notification.requestPermission() !== 'granted') {
        throw new Error('Notification permission was not granted. Check your device settings.');
      }
      const registration = await navigator.serviceWorker.register('/sw.js');
      let subscription = await registration.pushManager.getSubscription();
      if (enabled && subscription) {
        const response = await fetch(`${API_BASE}/api/push/subscriptions`, {
          method: 'DELETE', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!response.ok) throw new Error('Unable to turn off push notifications.');
        if (!await subscription.unsubscribe()) throw new Error('Unable to unsubscribe this device.');
        setEnabled(false);
      } else {
        const response = await fetch(`${API_BASE}/api/push/public-key`, { credentials: 'include' });
        const config = await response.json();
        if (!response.ok) throw new Error(config.error || 'Push notifications are unavailable.');
        if (!subscription) {
          const bytes = Uint8Array.from(atob(config.publicKey.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
          subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
        }
        await register(subscription);
        setEnabled(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="dashboard-panel admin-applications">
    <div className="panel-heading"><div><p className="eyebrow">NOTIFICATIONS</p><h2>Updates and reminders</h2></div></div>
    <p>Receive booking, payment and message updates, plus reminders before confirmed lessons. Push notifications stop when you sign out.</p>
    {supported ? <button className="book-button compact" type="button" disabled={busy} onClick={toggle}>{busy ? 'Please wait...' : enabled ? 'Turn off push notifications' : 'Enable push notifications'}</button> : <p className="muted">Push notifications are available in the Android app on supported devices.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="text-button" type="button" onClick={() => loadNotifications().catch((err) => setError(err.message))}>Refresh updates</button>
    <div className="detail-list">{notifications.length ? notifications.map((notification) => <div className="notification-item" key={notification.id}><strong>{notification.title}</strong><p>{notification.message}</p><span>{new Date(notification.created_at).toLocaleString()}</span></div>) : <p className="muted">You have no notifications.</p>}</div>
  </section>;
}

function DashboardHomeHero({ role, identity }) {
  return (
    <section className="home-hero">
      <p className="home-eyebrow">{role} dashboard</p>
      <h1>Hello, {identity}.</h1>
      <p>{role === 'Student' ? 'Ready for your next drive?' : 'Here is your teaching day.'}</p>
    </section>
  );
}

function DashboardPageHeading({ eyebrow, title, description, id }) {
  return (
    <header className="portal-heading">
      <p className="home-eyebrow">{eyebrow}</p>
      <h1 id={id}>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

function DashboardShortcuts({ items }) {
  return (
    <section className="home-shortcuts" aria-label="Quick actions">
      <h2>Quick actions</h2>
      <div className="home-shortcut-grid">
        {items.map(({ label, icon: Icon, onClick }) => (
          <button type="button" key={label} onClick={onClick}>
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function openAccountSection(id) {
  const section = document.getElementById(id);
  if (section) {
    section.open = true;
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function InstructorDashboard({ contact, user, onSignOut }) {
  const inbox = useInbox();
  const [overview, setOverview] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const menuRef = useRef(null);
  const showAvailabilityRef = useRef(false);
  const showProfileRef = useRef(false);

  const loadOverview = () => {
    setLoading(true);
    fetch(`${API_BASE}/api/instructor/overview`, { credentials: 'include' })
      .then((response) => response.ok ? response.json() : response.json().then((result) => { throw new Error(result.error || 'Unable to load instructor portal.'); }))
      .then(setOverview)
      .catch((error) => setActionMessage(error.message))
      .finally(() => setLoading(false));
  };

  useEffect(loadOverview, []);
  useEffect(() => {
    if (overview && isPlaceholderName(overview.profile?.display_name)) {
      setActionMessage('Please update your name in Profile so students see the correct instructor name.');
    }
  }, [overview]);
  useEffect(() => {
    setMenuOpen(false);
    if (activeTab === 'account' && showAvailabilityRef.current) {
      showAvailabilityRef.current = false;
      openAccountSection('instructor-availability');
    }
    if (activeTab === 'account' && showProfileRef.current) {
      showProfileRef.current = false;
      openAccountSection('account-profile');
    }
  }, [activeTab]);
  useEffect(() => {
    const closeMenu = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

  const updateBooking = async (booking, status) => {
    try {
      const response = await fetch(`${API_BASE}/api/bookings/${booking.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update lesson.');
      setActionMessage(`Lesson marked ${status}.`);
      loadOverview();
    } catch (error) {
      setActionMessage(error.message);
    }
  };
  const approvePayment = async (paymentId) => {
    const response = await fetch(`${API_BASE}/api/payments/${paymentId}/approve`, { method: 'PATCH', credentials: 'include' });
    const result = await response.json();
    if (!response.ok) {
      setActionMessage(result.error || 'Unable to approve payment.');
      return;
    }
    setActionMessage('Payment approved.');
    loadOverview();
  };

  if (loading || !overview) return <main className="page"><p className="loading-message">Loading instructor portal...</p></main>;
  const profile = overview.profile || {};
  const identity = displayIdentity(profile.display_name, contact);
  const upcoming = overview.bookings.filter((booking) => ['pending', 'confirmed'].includes(booking.status));
  const nextLesson = upcoming[0];
  const initials = (profile.display_name || 'Instructor').slice(0, 2).toUpperCase();
  const nav = [['home', Home, 'Home'], ['schedule', CalendarDays, 'Schedule'], ['students', UsersRound, 'Students'], ['account', UserRound, 'Account']];
  const showAvailability = () => {
    showAvailabilityRef.current = true;
    setActiveTab('account');
  };
  const showProfile = () => {
    setMenuOpen(false);
    if (activeTab === 'account') {
      openAccountSection('account-profile');
    } else {
      showProfileRef.current = true;
      setActiveTab('account');
    }
  };

  return (
    <main className={`dashboard-page portal-page instructor-portal${activeTab === 'home' ? ' home-screen' : ''}`}>
      <header className="dashboard-header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
        <nav className="dashboard-nav" aria-label="Instructor navigation">
          <button className={activeTab === 'home' ? 'active' : ''} type="button" onClick={() => setActiveTab('home')}>Overview</button>
          <button className={activeTab === 'schedule' ? 'active' : ''} type="button" onClick={() => setActiveTab('schedule')}>My schedule</button>
          <button className={activeTab === 'students' ? 'active' : ''} type="button" onClick={() => setActiveTab('students')}>Students</button>
        </nav>
        <div className="profile-actions" ref={menuRef}>
          <InboxButton inbox={inbox} />
          <button className="user-menu-button" type="button" aria-label="Open user menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <span className="user-avatar">{profile.profile_image ? <img src={profile.profile_image} alt="" /> : identity.slice(0, 2).toUpperCase()}</span><span className="burger-icon"><i /><i /><i /></span>
          </button>
          {menuOpen && <div className="user-menu"><strong>{identity}</strong><span>{contact}</span><button type="button" onClick={showProfile}>Profile</button><button type="button" onClick={() => { setMenuOpen(false); inbox.show(); }}>Inbox</button><button type="button" onClick={() => { setMenuOpen(false); setActionMessage('Instructor help is available from the support centre.'); }}>Help</button><button type="button" onClick={() => { setMenuOpen(false); setActionMessage('Safety guidance and driving support are available here.'); }}>Safety</button><button type="button" onClick={onSignOut}>Sign out</button></div>}
        </div>
      </header>
      <InboxDialog inbox={inbox} />
      <div className="dashboard-content">
        {actionMessage && <div className="action-message" role="status">{actionMessage}<button type="button" onClick={() => setActionMessage('')}>×</button></div>}
        {activeTab === 'home' && <>
          <DashboardHomeHero role="Instructor" identity={identity} />
          <section className="home-feature" aria-label="Next lesson">
            <p className="home-eyebrow">On your schedule</p>
            <h2>{nextLesson?.lesson_type || 'No upcoming lessons'}</h2>
            {nextLesson ? <>
              <p>{new Date(nextLesson.starts_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {new Date(nextLesson.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(nextLesson.ends_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              <p>Student: {nextLesson.student_name} · {nextLesson.status}</p>
              {nextLesson.notes && <p>{nextLesson.notes}</p>}
              <div className="home-feature-actions">
                <button type="button" onClick={() => updateBooking(nextLesson, 'completed')}>Mark completed</button>
                <button type="button" onClick={() => updateBooking(nextLesson, 'cancelled')}>Cancel lesson</button>
              </div>
            </> : <p>Your schedule is clear.</p>}
          </section>
          <DashboardShortcuts items={[
            { label: 'Schedule', icon: CalendarDays, onClick: () => setActiveTab('schedule') },
            { label: 'Students', icon: UsersRound, onClick: () => setActiveTab('students') },
            { label: 'Availability', icon: Clock3, onClick: showAvailability },
          ]} />
          <section className="home-summary" aria-label="Instructor summary">
            <div><strong>{overview.stats.upcomingLessons}</strong><span>Upcoming lessons</span></div>
            <div><strong>{overview.stats.activeStudents}</strong><span>Active students</span></div>
            <div><strong>{overview.stats.completedLessons}</strong><span>Lessons completed</span></div>
          </section>
          <details className="home-more">
            <summary>Availability and upcoming students</summary>
            <section className="dashboard-panel"><div className="panel-heading"><div><p className="eyebrow">AVAILABILITY</p><h2>Teaching hours</h2></div><strong>{overview.availability.length}</strong></div><p className="muted">{overview.blocks.length ? `${overview.blocks.length} blocked period(s) coming up.` : 'Block dates or times when you cannot teach.'}</p><button className="text-button" type="button" onClick={showAvailability}>Manage availability →</button></section>
            <section className="dashboard-panel history-panel"><div className="panel-heading"><div><p className="eyebrow">UPCOMING</p><h2>Next students</h2></div><button className="text-button" type="button" onClick={() => setActiveTab('schedule')}>See all →</button></div>{upcoming.slice(0, 3).map((booking) => <div className="history-row" key={booking.id}><span className="history-date">{new Date(booking.starts_at).toLocaleDateString()}</span><strong>{booking.student_name}</strong><span className="history-instructor">{booking.lesson_type}</span><span className="completed">{booking.status}</span></div>)}{!upcoming.length && <p className="muted">No upcoming student lessons.</p>}</section>
          </details>
        </>}
        {activeTab === 'schedule' && <InstructorSchedule bookings={overview.bookings} onUpdate={updateBooking} onApprovePayment={approvePayment} onMoved={() => { setActionMessage('Lesson moved successfully.'); loadOverview(); }} />}
        {activeTab === 'students' && <InstructorStudents bookings={overview.bookings} />}
        {activeTab === 'account' && (
          <section className="app-view" aria-labelledby="instructor-account-title">
            <DashboardPageHeading eyebrow="Account" title="Your account" description="Manage your profile, notifications and teaching availability." id="instructor-account-title" />
            <details className="portal-section"><summary>Notifications</summary><NotificationsPanel /></details>
            <details className="portal-section" id="account-profile"><summary>Profile picture and name</summary><ProfileEditor profile={profile} endpoint="/api/profiles/account" onSaved={loadOverview} title="Profile" /></details>
            <details className="portal-section"><summary>Contact and instructor details</summary><InstructorAccount profile={profile} onSaved={loadOverview} /></details>
            <details className="portal-section" id="instructor-availability"><summary>Teaching availability</summary><InstructorAvailability availability={overview.availability} blocks={overview.blocks} onSaved={loadOverview} /></details>
          </section>
        )}
      </div>
      <nav className="floating-nav" aria-label="Main navigation">{nav.map(([tab, Icon, label]) => <button className={activeTab === tab ? 'active' : ''} aria-current={activeTab === tab ? 'page' : undefined} type="button" key={tab} onClick={() => setActiveTab(tab)}><Icon size={20} strokeWidth={2} aria-hidden="true" /><small>{label}</small></button>)}</nav>
      <PortalFooter />
    </main>
  );
}

function ProfileEditor({ profile, endpoint, onSaved, title = 'Edit profile' }) {
  const [name, setName] = useState(displayIdentity(profile.display_name, profile.contact));
  const [image, setImage] = useState(profile.profile_image || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const chooseImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 1800000) {
      setError('Choose a PNG, JPEG, WEBP, or GIF image under 1.8MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result);
    reader.readAsDataURL(file);
  };
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ display_name: name, profile_image: image || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to save profile.');
      setMessage('Profile saved.');
      onSaved();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };
  return <section className="dashboard-panel app-view account-editor"><p className="eyebrow">PROFILE</p><h1>{title}</h1><p className="view-intro">Update your name and profile picture shown across FirstGear.</p><div className="profile-picture-preview">{image ? <img src={image} alt="Profile preview" /> : <span>{name.slice(0, 2).toUpperCase() || 'S'}</span>}</div><form className="profile-form" onSubmit={save}><label htmlFor="profile-name">Name</label><input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} required /><label htmlFor="profile-picture">Profile picture</label><input id="profile-picture" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={chooseImage} /><button className="book-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button>{message && <p className="form-success" role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}</form></section>;
}

function InstructorAccount({ profile, onSaved }) {
  const [form, setForm] = useState({
    display_name: displayIdentity(profile.display_name, profile.contact),
    contact: profile.contact || '',
    phone: profile.phone || '',
    bio: profile.bio || '',
    license_number: profile.license_number || '',
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/instructor/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to save profile.');
      setMessage('Profile details saved.');
      onSaved();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };
  return <section className="dashboard-panel app-view account-editor"><p className="eyebrow">INSTRUCTOR ACCOUNT</p><h1>Edit profile</h1><p className="view-intro">Keep your contact details up to date so FirstGear and your students can reach you.</p><form className="profile-form" onSubmit={save}><label htmlFor="instructor-name">Name</label><input id="instructor-name" value={form.display_name} onChange={update('display_name')} required /><label htmlFor="instructor-email">Email</label><input id="instructor-email" type="email" value={form.contact} onChange={update('contact')} required /><label htmlFor="instructor-phone">Phone number</label><input id="instructor-phone" type="tel" value={form.phone} onChange={update('phone')} placeholder="+44 7000 000000" /><label htmlFor="instructor-license">Licence number</label><input id="instructor-license" value={form.license_number} onChange={update('license_number')} /><label htmlFor="instructor-bio">Bio</label><textarea id="instructor-bio" value={form.bio} onChange={update('bio')} rows="4" placeholder="Tell students about your experience" /><button className="book-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button>{message && <p className="form-success" role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}</form></section>;
}

function InstructorAvailability({ availability, blocks, onSaved }) {
  const [form, setForm] = useState({ starts_at: '', ends_at: '', reason: '' });
  const [error, setError] = useState('');
  const addBlock = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/instructor/blocks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ starts_at: new Date(form.starts_at).toISOString(), ends_at: new Date(form.ends_at).toISOString(), reason: form.reason }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to block this time.');
      setForm({ starts_at: '', ends_at: '', reason: '' });
      onSaved();
    } catch (saveError) {
      setError(saveError.message);
    }
  };
  const removeBlock = async (block) => {
    const response = await fetch(`${API_BASE}/api/instructor/blocks/${block.id}`, { method: 'DELETE', credentials: 'include' });
    if (!response.ok) {
      const result = await response.json();
      setError(result.error || 'Unable to remove blocked time.');
      return;
    }
    onSaved();
  };
  return <section className="dashboard-panel app-view availability-editor"><p className="eyebrow">AVAILABILITY</p><h1>Block calendar time</h1><p className="view-intro">Students cannot book during these periods. Use this for holidays, appointments, or personal time.</p><div className="availability-hours"><strong>Weekly teaching hours</strong>{availability.length ? availability.map((item) => <span key={item.id}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][item.weekday]} {String(item.start_time).slice(0, 5)}–{String(item.end_time).slice(0, 5)}</span>) : <span className="muted">No weekly hours configured.</span>}</div><form className="profile-form" onSubmit={addBlock}><label htmlFor="block-start">Unavailable from</label><input id="block-start" type="datetime-local" value={form.starts_at} onChange={(event) => setForm({ ...form, starts_at: event.target.value })} required /><label htmlFor="block-end">Unavailable until</label><input id="block-end" type="datetime-local" value={form.ends_at} onChange={(event) => setForm({ ...form, ends_at: event.target.value })} required /><label htmlFor="block-reason">Reason (optional)</label><input id="block-reason" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} placeholder="Holiday, appointment, unavailable" /><button className="book-button" type="submit">Block this time</button>{error && <p className="form-error" role="alert">{error}</p>}</form><div className="blocked-list"><h2>Upcoming blocked times</h2>{blocks.length ? blocks.map((block) => <div className="blocked-row" key={block.id}><div><strong>{new Date(block.starts_at).toLocaleString()}</strong><span> until {new Date(block.ends_at).toLocaleString()}</span>{block.reason && <small>{block.reason}</small>}</div><button className="text-button" type="button" onClick={() => removeBlock(block)}>Remove</button></div>) : <p className="muted">No blocked times.</p>}</div></section>;
}

function InstructorSchedule({ bookings, onUpdate, onApprovePayment, onMoved }) {
  const [month, setMonth] = useState(() => new Date());
  const [lessonFilter, setLessonFilter] = useState('upcoming');
  const [movingBooking, setMovingBooking] = useState(null);
  const [moveDate, setMoveDate] = useState('');
  const [moveTime, setMoveTime] = useState('10:00');
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstDay = monthStart.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstDay + 1;
    return day > 0 && day <= daysInMonth ? new Date(month.getFullYear(), month.getMonth(), day) : null;
  });
  const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const lessonsForDay = (date) => bookings.filter((booking) => dayKey(new Date(booking.starts_at)) === dayKey(date));
  const todayKey = dayKey(new Date());
  const upcomingBookings = bookings.filter((booking) => new Date(booking.ends_at) >= new Date() && booking.status !== 'completed' && booking.status !== 'cancelled');
  const pastBookings = bookings.filter((booking) => new Date(booking.ends_at) < new Date() || booking.status === 'completed');
  const visibleBookings = lessonFilter === 'past' ? pastBookings : upcomingBookings;
  const openMove = (booking) => {
    const start = new Date(booking.starts_at);
    setMovingBooking(booking);
    setMoveDate(`${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`);
    setMoveTime(`${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`);
  };
  const submitMove = async (event) => {
    event.preventDefault();
    const startsAt = new Date(`${moveDate}T${moveTime}`);
    const endsAt = new Date(startsAt.getTime() + (movingBooking.duration_minutes || 60) * 60000);
    const response = await fetch(`${API_BASE}/api/bookings/${movingBooking.id}/schedule`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() }),
    });
    const result = await response.json();
    if (!response.ok) {
      window.alert(result.error || 'Unable to move lesson.');
      return;
    }
    setMovingBooking(null);
    onMoved();
  };

  return <section className="app-view schedule-view">
    <DashboardPageHeading eyebrow="Schedule" title="My calendar" description="Upcoming lessons at a glance." />
    <div className="schedule-title"><div className="calendar-controls"><button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong><button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></div></div>
    <div className="calendar-card">
      <div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{cells.map((date, index) => {
        const lessons = date ? lessonsForDay(date) : [];
        return <div className={`calendar-day${date && dayKey(date) === todayKey ? ' today' : ''}${date ? '' : ' empty'}`} key={date ? dayKey(date) : `empty-${index}`}>
          {date && <><span className="calendar-date">{date.getDate()}</span>{lessons.map((booking) => <div className="calendar-lesson" key={booking.id} title={`${booking.student_name} - ${booking.lesson_type}`}><strong>{new Date(booking.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong><span>{booking.student_name}</span></div>)}</>}
        </div>;
      })}</div>
    </div>
    <div className="schedule-filters" role="tablist" aria-label="Lesson history filter"><button className={lessonFilter === 'upcoming' ? 'active' : ''} type="button" role="tab" aria-selected={lessonFilter === 'upcoming'} onClick={() => setLessonFilter('upcoming')}>Upcoming ({upcomingBookings.length})</button><button className={lessonFilter === 'past' ? 'active' : ''} type="button" role="tab" aria-selected={lessonFilter === 'past'} onClick={() => setLessonFilter('past')}>Past lessons ({pastBookings.length})</button></div>
    <div className="dashboard-panel detail-list schedule-list"><div className="panel-heading"><div><p className="eyebrow">{lessonFilter === 'past' ? 'HISTORY' : 'LESSON LIST'}</p><h2>{lessonFilter === 'past' ? 'Past lessons' : 'Upcoming lessons'}</h2></div><span className="status-pill">{visibleBookings.length}</span></div>{visibleBookings.length ? visibleBookings.map((booking) => <div className="detail-row" key={booking.id}><span>{new Date(booking.starts_at).toLocaleString()}</span><strong>{booking.student_name}<br /><small>{booking.lesson_type}</small></strong><span className="status-pill">{booking.status}</span>{booking.payment_status === 'submitted' && <button className="book-button compact" type="button" onClick={() => onApprovePayment(booking.payment_id)}>Approve payment</button>}{lessonFilter === 'upcoming' && ['pending', 'confirmed'].includes(booking.status) && <><button className="text-button" type="button" onClick={() => openMove(booking)}>Move</button><button className="text-button" type="button" onClick={() => onUpdate(booking, 'completed')}>Complete</button></>}</div>) : <p className="muted">{lessonFilter === 'past' ? 'No past lessons yet.' : 'No upcoming lessons scheduled.'}</p>}</div>
    {movingBooking && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMovingBooking(null); }}><section className="dashboard-panel detail-view message-dialog" role="dialog" aria-modal="true"><div className="panel-heading"><div><p className="eyebrow">MOVE LESSON</p><h2>{movingBooking.student_name}</h2></div><button className="dialog-close" type="button" onClick={() => setMovingBooking(null)} aria-label="Close move lesson dialog">×</button></div><p className="muted">{movingBooking.lesson_type}</p><form className="reschedule-form" onSubmit={submitMove}><label htmlFor="move-date">New date</label><input id="move-date" type="date" min={new Date().toISOString().slice(0, 10)} value={moveDate} onChange={(event) => setMoveDate(event.target.value)} required /><label htmlFor="move-time">New start time</label><input id="move-time" type="time" value={moveTime} onChange={(event) => setMoveTime(event.target.value)} required /><button className="book-button" type="submit">Save new time</button></form></section></div>}
  </section>;
}

function InstructorStudents({ bookings }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setMessage('');
    setMessageError('');
  }, [selectedStudent?.student_id]);
  const students = [...new Map(bookings.map((booking) => [booking.student_id, booking])).values()];
  const filtered = students.filter((student) => `${student.student_name} ${student.student_contact}`.toLowerCase().includes(query.toLowerCase()));
  const pageSize = 5;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const changeQuery = (event) => {
    setQuery(event.target.value);
    setPage(1);
  };
  const sendMessage = async (event) => {
    event.preventDefault();
    setSending(true);
    setMessageError('');
    try {
      const response = await fetch(`${API_BASE}/api/instructor/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ student_id: selectedStudent.student_id, message }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to send message.');
      setSelectedStudent(null);
      setMessage('');
    } catch (error) {
      setMessageError(error.message);
    } finally {
      setSending(false);
    }
  };
  return <section className="app-view students-view"><p className="eyebrow">STUDENTS</p><h1>My students</h1><p className="view-intro">Search and manage students assigned to your lessons.</p><div className="student-toolbar"><label className="search-field" htmlFor="student-search"><span>⌕</span><input id="student-search" type="search" placeholder="Search students" value={query} onChange={changeQuery} /></label><span className="muted">{filtered.length} student{filtered.length === 1 ? '' : 's'}</span></div><div className="dashboard-panel student-list">{visible.length ? visible.map((student) => <button className="student-row" type="button" key={student.student_id} onClick={() => { setMessageError(''); setSelectedStudent(student); }}><span className="student-avatar-small">{student.student_name.slice(0, 2).toUpperCase()}</span><span className="student-row-info"><strong>{student.student_name}</strong><small>{student.student_contact}</small></span><span className="student-row-arrow">›</span></button>) : <p className="muted">No students found.</p>}<div className="pagination"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button type="button" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button></div></div>{selectedStudent && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedStudent(null); }}><section className="dashboard-panel detail-view message-dialog" role="dialog" aria-modal="true"><div className="panel-heading"><div><p className="eyebrow">STUDENT</p><h2>{selectedStudent.student_name}</h2></div><button className="dialog-close" type="button" onClick={() => setSelectedStudent(null)} aria-label="Close student dialog">×</button></div><p className="muted">{selectedStudent.student_contact}</p><p className="muted">Assigned lesson: {selectedStudent.lesson_type}</p><form className="message-form" onSubmit={sendMessage}><label htmlFor="student-message">Message student</label><textarea id="student-message" placeholder={`Message ${selectedStudent.student_name}`} value={message} onChange={(event) => setMessage(event.target.value)} maxLength={2000} required />{messageError && <p className="form-error" role="alert">{messageError}</p>}<button className="book-button" type="submit" disabled={sending}>{sending ? 'Sending...' : 'Send message'}</button></form></section></div>}</section>;
}

function StudentDashboard({ contact, onSignOut }) {
  const inbox = useInbox();
  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('10:00');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('10:00');
  const [activePanel, setActivePanel] = useState(null);
  const [instructorMessage, setInstructorMessage] = useState('');
  const [messageError, setMessageError] = useState('');
  const [messageSending, setMessageSending] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentReferenceStatus, setPaymentReferenceStatus] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [instructors, setInstructors] = useState([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState('');
  const [instructorApplication, setInstructorApplication] = useState({ display_name: '', phone: '', bio: '', license_number: '' });
  const [applicationStatus, setApplicationStatus] = useState('');
  const [applicationSaving, setApplicationSaving] = useState(false);
  const menuRef = useRef(null);
  const journeyRef = useRef(null);
  const showProfileRef = useRef(false);

  useEffect(() => {
    if (activeTab === 'account' && showProfileRef.current) {
      showProfileRef.current = false;
      openAccountSection('account-profile');
    }
  }, [activeTab]);

  useEffect(() => {
    fetch(`${API_BASE}/api/student/overview`, { credentials: 'include' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to load your student data.');
        return result;
      })
      .then(setOverview)
      .catch((error) => setLoadError(error.message));
  }, []);
  useEffect(() => {
    if (overview && isPlaceholderName(overview.profile?.display_name)) {
      setActionMessage('Please update your name in Profile so your account is personalised.');
    }
  }, [overview]);
  useEffect(() => {
    fetch(`${API_BASE}/api/instructors`)
      .then((response) => response.ok ? response.json() : [])
      .then(setInstructors)
      .catch(() => setInstructors([]));
  }, []);
  useEffect(() => {
    const closeMenu = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

  if (loadError) {
    return <main className="dashboard-page"><div className="dashboard-content"><p className="form-error">{loadError}</p><button className="book-button" type="button" onClick={onSignOut}>Return to sign in</button></div></main>;
  }

  if (!overview) {
    return <main className="dashboard-page"><p className="loading-message">Loading your FirstGear student portal...</p></main>;
  }

  const lesson = overview.nextLesson;
  const instructor = lesson?.instructor_name || 'Not assigned';
  const identity = displayIdentity(overview.profile?.display_name, contact);
  const completedLessons = overview.progress.completedLessons;
  const progressPercent = overview.progress.overallPercent;
  const showAction = (message, target) => {
    setActionMessage(message);
    if (target) {
      if (journeyRef.current) journeyRef.current.open = true;
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  const selectTab = (tab) => {
    setActiveTab(tab);
    setUserMenuOpen(false);
    if (tab === 'home') setActionMessage('You are viewing your student overview.');
    if (tab === 'book') setActionMessage('Lesson booking is ready.');
    if (tab === 'activity') setActionMessage(`${overview.bookings.length} lesson booking(s) loaded from PostgreSQL.`);
  };
  const menuAction = (action) => {
    setUserMenuOpen(false);
    action();
  };
  const showProfile = () => {
    if (activeTab === 'account') {
      openAccountSection('account-profile');
    } else {
      showProfileRef.current = true;
      setActiveTab('account');
    }
  };
  const sendInstructorMessage = async (event) => {
    event.preventDefault();
    setMessageError('');
    if (!lesson?.instructor_id) {
      setMessageError('An instructor must be assigned before you can send a message.');
      return;
    }
    setMessageSending(true);
    try {
      const response = await fetch(`${API_BASE}/api/student/messages`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ booking_id: lesson.id, message: instructorMessage }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to send your message.');
      setInstructorMessage('');
      setActivePanel(null);
      setActionMessage(`Message sent to ${instructor}.`);
    } catch (error) {
      setMessageError(error.message);
    } finally {
      setMessageSending(false);
    }
  };
  const submitPaymentReference = (event) => {
    event.preventDefault();
    const reference = paymentReference.trim();
    const payment = overview.payments.find((item) => item.status === 'pending' || item.status === 'submitted');
    if (!reference || !payment) {
      setPaymentReferenceStatus('Enter the reference shown on your bank transfer.');
      return;
    }
    setPaymentSubmitting(true);
    fetch(`${API_BASE}/api/payments/${payment.id}/reference`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider_reference: reference }),
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to submit payment reference.');
      setPaymentReferenceStatus('Reference submitted. FirstGear will verify your payment.');
      setPaymentReference('');
      const overviewResponse = await fetch(`${API_BASE}/api/student/overview`, { credentials: 'include' });
      if (overviewResponse.ok) setOverview(await overviewResponse.json());
    }).catch((error) => setPaymentReferenceStatus(error.message)).finally(() => setPaymentSubmitting(false));
  };

  const submitBooking = async (event) => {
    event.preventDefault();
    if (!selectedLesson || !bookingDate) {
      setActionMessage('Choose a lesson and date first.');
      return;
    }

    const startsAt = new Date(`${bookingDate}T${bookingTime}`);
    const endsAt = new Date(startsAt.getTime() + selectedLesson.duration_minutes * 60000);
    setBookingLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/bookings`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instructor_id: selectedInstructorId ? Number(selectedInstructorId) : null,
          lesson_type_id: selectedLesson.id,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          notes: 'Booked from the student portal',
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to book this lesson.');
      setActionMessage('Lesson booked. Please complete the bank transfer and submit your reference.');
      setActiveTab('payments');
      setSelectedLesson(null);
      setSelectedInstructorId('');
      setBookingDate('');
      const overviewResponse = await fetch(`${API_BASE}/api/student/overview`, { credentials: 'include' });
      if (overviewResponse.ok) setOverview(await overviewResponse.json());
    } catch (error) {
      setActionMessage(error.message);
    } finally {
      setBookingLoading(false);
    }
  };

  const submitInstructorApplication = async (event) => {
    event.preventDefault();
    setApplicationSaving(true);
    setApplicationStatus('');
    try {
      const response = await fetch(`${API_BASE}/api/instructor/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(instructorApplication),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to submit instructor application.');
      setApplicationStatus('Application submitted. FirstGear will review your details.');
    } catch (error) {
      setApplicationStatus(error.message);
    } finally {
      setApplicationSaving(false);
    }
  };

  const submitReschedule = async (event) => {
    event.preventDefault();
    if (!selectedBooking || !rescheduleDate) return;
    const startsAt = new Date(`${rescheduleDate}T${rescheduleTime}`);
    const endsAt = new Date(startsAt.getTime() + selectedBooking.duration_minutes * 60000);
    setBookingLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/bookings/${selectedBooking.id}/schedule`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to reschedule this lesson.');
      setActionMessage('Reschedule request saved. Your instructor will confirm the new time.');
      setSelectedBooking(null);
      const overviewResponse = await fetch(`${API_BASE}/api/student/overview`, { credentials: 'include' });
      if (overviewResponse.ok) setOverview(await overviewResponse.json());
    } catch (error) {
      setActionMessage(error.message);
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <main className={`dashboard-page portal-page${activeTab === 'home' ? ' home-screen' : ''}`}>
      <header className="dashboard-header">
        <a className="logo" href="/" aria-label="FirstGear home">FIRSTGEAR</a>
        <nav className="dashboard-nav" aria-label="Student navigation">
          <button className={activeTab === 'home' ? 'active' : ''} type="button" onClick={() => selectTab('home')}>Overview</button>
          <button className={activeTab === 'activity' ? 'active' : ''} type="button" onClick={() => selectTab('activity')}>My lessons</button>
          <button className={activeTab === 'home' ? 'active' : ''} type="button" onClick={() => { setActiveTab('home'); requestAnimationFrame(() => showAction('Your progress is calculated from completed bookings.', 'progress')); }}>Progress</button>
          <button className={activeTab === 'payments' ? 'active' : ''} type="button" onClick={() => selectTab('payments')}>Payments</button>
        </nav>
        <div className="profile-actions" ref={menuRef}>
          <InboxButton inbox={inbox} />
          <button
            className="user-menu-button"
            type="button"
            aria-label="Open user menu"
            aria-expanded={userMenuOpen}
            onClick={() => setUserMenuOpen(!userMenuOpen)}
          >
            <span className="user-avatar">{overview.profile?.profile_image ? <img src={overview.profile.profile_image} alt="" /> : identity.slice(0, 2).toUpperCase()}</span>
            <span className="burger-icon"><i /><i /><i /></span>
          </button>
          {userMenuOpen && (
            <div className="user-menu">
              <strong>{identity}</strong>
              <span>{contact}</span>
              <button type="button" onClick={() => menuAction(showProfile)}>Profile</button>
              <button type="button" onClick={() => menuAction(inbox.show)}>Inbox</button>
              <button type="button" onClick={() => menuAction(() => selectTab('payments'))}>Wallet</button>
              <button type="button" onClick={() => menuAction(() => showAction('FirstGear help is available from the support centre.'))}>Help</button>
              <button type="button" onClick={() => menuAction(() => showAction('Safety guidance and driving support are available here.'))}>Safety</button>
              <button type="button" onClick={() => menuAction(onSignOut)}>Sign out</button>
            </div>
          )}
        </div>
      </header>
      <InboxDialog inbox={inbox} />

      <div className="dashboard-content">
        {activeTab === 'home' && (
          <>
        {actionMessage && <div className="action-message" role="status">{actionMessage}<button type="button" onClick={() => setActionMessage('')}>×</button></div>}
        <DashboardHomeHero role="Student" identity={identity} />

        <section className="home-feature" id="lessons" aria-label="Next lesson">
          <p className="home-eyebrow">Coming up</p>
          <h2>{lesson?.lesson_type || 'No lesson booked'}</h2>
          {lesson ? <>
            <p>{new Date(lesson.starts_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {new Date(lesson.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(lesson.ends_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
            <p>Instructor: {instructor} · {lesson.status}</p>
            {lesson.notes && <p>{lesson.notes}</p>}
            <div className="home-feature-actions">
              <button type="button" onClick={() => setSelectedBooking({ ...lesson, mode: 'details' })}>View details</button>
              <button type="button" onClick={() => setSelectedBooking({ ...lesson, mode: 'reschedule' })}>Reschedule</button>
            </div>
          </> : <>
            <p>Choose a time that works for you.</p>
            <div className="home-feature-actions"><button type="button" onClick={() => selectTab('book')}>Book a lesson</button></div>
          </>}
        </section>
            {selectedBooking && (
              <div className="booking-dialog">
                <div className="panel-heading">
                  <div><p className="eyebrow">{selectedBooking.mode === 'details' ? 'LESSON DETAILS' : 'RESCHEDULE LESSON'}</p><h2>{selectedBooking.lesson_type}</h2></div>
                  <button className="dialog-close" type="button" onClick={() => setSelectedBooking(null)} aria-label="Close lesson dialog">×</button>
                </div>
                {selectedBooking.mode === 'details' ? (
                  <div className="lesson-detail-list">
                    <p><strong>Date:</strong> {new Date(selectedBooking.starts_at).toLocaleDateString()}</p>
                    <p><strong>Time:</strong> {new Date(selectedBooking.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(selectedBooking.ends_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                    <p><strong>Instructor:</strong> {selectedBooking.instructor_name}</p>
                    <p><strong>Status:</strong> {selectedBooking.status}</p>
                    <p>{selectedBooking.notes || 'No additional notes for this lesson.'}</p>
                  </div>
                ) : (
                  <form className="reschedule-form" onSubmit={submitReschedule}>
                    <label htmlFor="reschedule-date">New date</label>
                    <input id="reschedule-date" type="date" min={new Date().toISOString().slice(0, 10)} value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} required />
                    <label htmlFor="reschedule-time">New start time</label>
                    <input id="reschedule-time" type="time" value={rescheduleTime} onChange={(event) => setRescheduleTime(event.target.value)} required />
                    <button className="book-button" type="submit" disabled={bookingLoading}>{bookingLoading ? 'Saving...' : 'Save new time'}</button>
                  </form>
                )}
              </div>
            )}
        <DashboardShortcuts items={[
          { label: 'Book lesson', icon: Plus, onClick: () => selectTab('book') },
          { label: 'Messages', icon: Mail, onClick: inbox.show },
          { label: 'Progress', icon: TrendingUp, onClick: () => showAction('Your progress is calculated from completed bookings.', 'progress') },
        ]} />
        <section className="home-summary" aria-label="Driving progress summary">
          <div><strong>{completedLessons}</strong><span>Lessons completed</span></div>
          <div><strong>{progressPercent}%</strong><span>Overall progress</span></div>
          <div><strong>{inbox.notifications.length}</strong><span>Notifications</span></div>
        </section>
        <details className="home-more" ref={journeyRef}>
          <summary>Progress, instructor and history</summary>
        <div className="dashboard-grid">
          <section className="dashboard-panel progress-panel" id="progress">
            <div className="panel-heading"><div><p className="eyebrow">YOUR PROGRESS</p><h2>Keep moving forward</h2></div><strong className="progress-value">{progressPercent}%</strong></div>
            <div className="progress-track"><span style={{ width: `${progressPercent}%` }} /></div>
            <ul className="milestones">
              <li className="complete">✓ Vehicle safety checks</li>
              <li className="complete">✓ Moving off and stopping</li>
              <li className="complete">✓ Junctions and roundabouts</li>
              <li>○ Independent driving</li>
            </ul>
            <button className="text-button" type="button" onClick={() => showAction('Your progress is calculated from completed bookings.', 'progress')}>View full progress →</button>
          </section>
        </div>

        <div className="dashboard-grid lower-grid">
          <section className="dashboard-panel instructor-panel">
            <div className="panel-heading"><div><p className="eyebrow">INSTRUCTOR</p><h2>{instructor}</h2></div><span className="avatar">{instructor.slice(0, 2).toUpperCase()}</span></div>
            <p className="muted">{lesson?.instructor_bio || 'Your instructor details will appear when a lesson is booked.'}</p>
            <div className="instructor-actions">            <button className="book-button" type="button" onClick={() => setActivePanel('message')}>Message instructor</button><button className="text-button" type="button" onClick={() => setActivePanel('instructor')}>View profile</button></div>
          </section>
        </div>

        <section className="dashboard-panel history-panel" id="history">
          <div className="panel-heading"><div><p className="eyebrow">RECENT LESSONS</p><h2>Lesson history</h2></div><button className="text-button" type="button" onClick={() => setActivePanel('history')}>See all →</button></div>
          {overview.bookings.filter((booking) => booking.status === 'completed').map((booking) => (
            <div className="history-row" key={booking.id}><span className="history-date">{new Date(booking.starts_at).toLocaleDateString()}</span><strong>{booking.lesson_type}</strong><span className="history-instructor">with {booking.instructor_name}</span><span className="completed">Completed</span></div>
          ))}
          {!overview.bookings.some((booking) => booking.status === 'completed') && <p className="muted">Your completed lessons will appear here.</p>}
        </section>
        <section className="notification-strip">
          <div className="notification-bell">!</div>
          <div><strong>{inbox.notifications.length ? inbox.notifications[0].title : 'You are all set'}</strong><p>{inbox.notifications.length ? inbox.notifications[0].message : 'Your FirstGear account is up to date. We will notify you about upcoming lessons.'}</p></div>
          <button className="text-button" type="button" onClick={inbox.show}>View notifications →</button>
        </section>
        </details>
        {activePanel && (
          <section className={['message', 'instructor'].includes(activePanel) ? 'dialog-backdrop' : ''} onMouseDown={(event) => {
            if (['message', 'instructor'].includes(activePanel) && event.target === event.currentTarget) setActivePanel(null);
          }}>
          <section className={`dashboard-panel detail-view${['message', 'instructor'].includes(activePanel) ? ' message-dialog' : ''}`} role={['message', 'instructor'].includes(activePanel) ? 'dialog' : undefined} aria-modal={['message', 'instructor'].includes(activePanel) ? 'true' : undefined} aria-live="polite">
            <div className="panel-heading">
              <div><p className="eyebrow">FIRSTGEAR</p><h2>
                {activePanel === 'message' && `Message ${instructor}`}
                {activePanel === 'instructor' && 'Instructor profile'}
                {activePanel === 'payments' && 'Payment history'}
                {activePanel === 'history' && 'All lesson history'}
              </h2></div>
              <button className="dialog-close" type="button" onClick={() => setActivePanel(null)} aria-label="Close panel">×</button>
            </div>
            {activePanel === 'message' && (
              <form className="message-form" onSubmit={sendInstructorMessage}>
                <p className="muted">Ask a question about your next lesson or let your instructor know what you need.</p>
                <textarea aria-label="Message to instructor" placeholder={`Message ${instructor}`} value={instructorMessage} onChange={(event) => setInstructorMessage(event.target.value)} maxLength={2000} required />
                {messageError && <p className="form-error" role="alert">{messageError}</p>}
                <button className="book-button" type="submit" disabled={messageSending}>{messageSending ? 'Sending...' : 'Send message'}</button>
              </form>
            )}
            {activePanel === 'instructor' && <div className="profile-detail"><span className="large-avatar">{instructor.slice(0, 2).toUpperCase()}</span><h3>{instructor}</h3><p>{lesson?.instructor_bio || 'Experienced FirstGear driving instructor.'}</p><p className="muted">Assigned to your upcoming lessons.</p><button className="book-button" type="button" onClick={() => setActivePanel('message')}>Message {instructor}</button></div>}
            {activePanel === 'history' && <div className="detail-list">{overview.bookings.length ? overview.bookings.map((booking) => <div className="detail-row" key={booking.id}><span>{new Date(booking.starts_at).toLocaleDateString()}</span><strong>{booking.lesson_type}</strong><span className="status-pill">{booking.status}</span></div>) : <p className="muted">No lesson history yet.</p>}</div>}
          </section>
          </section>
        )}
          </>
        )}

        {activeTab === 'book' && (
          <section className="app-view" aria-labelledby="book-view-title">
            <DashboardPageHeading eyebrow="Booking" title="Book a driving lesson" description="Choose the lesson you want and we’ll help arrange a time with your instructor." id="book-view-title" />
            <div className="booking-options">
              {[
                { id: 1, name: 'Behind-the-wheel', description: 'Practical driving instruction', duration_minutes: 60, price_cents: 6500 },
                { id: 2, name: 'Road test preparation', description: 'Focused preparation for your driving test', duration_minutes: 90, price_cents: 9000 },
              ].map((lesson) => (
                <article className="booking-option" key={lesson.id}>
                  <div>
                    <p className="eyebrow">{lesson.id === 1 ? 'POPULAR' : 'TEST READY'}</p>
                    <h2>{lesson.name}</h2>
                    <p>{lesson.description} · {lesson.duration_minutes} minutes</p>
                  </div>
                  <strong>£{lesson.price_cents / 100}</strong>
                  <button className="book-button" type="button" onClick={() => setSelectedLesson(lesson)}>Choose lesson</button>
                </article>
              ))}
            </div>
            {selectedLesson && (
              <form className="booking-form" onSubmit={submitBooking}>
                <p className="eyebrow">CONFIRM YOUR BOOKING</p>
                <h2>{selectedLesson.name}</h2>
                <label htmlFor="booking-date">Date</label>
                <input id="booking-date" type="date" value={bookingDate} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setBookingDate(event.target.value)} required />
                <label htmlFor="booking-time">Start time</label>
                <input id="booking-time" type="time" value={bookingTime} onChange={(event) => setBookingTime(event.target.value)} required />
                <label htmlFor="booking-instructor">Instructor (optional)</label>
                <select id="booking-instructor" value={selectedInstructorId} onChange={(event) => setSelectedInstructorId(event.target.value)}>
                  <option value="">Let FirstGear assign an instructor</option>
                  {instructors.map((availableInstructor) => <option key={availableInstructor.id} value={availableInstructor.id}>{availableInstructor.display_name}</option>)}
                </select>
                <p className="muted">You can request a lesson now and an administrator will assign an instructor if you do not choose one.</p>
                <div className="booking-form-actions">
                  <button className="book-button" type="submit" disabled={bookingLoading}>{bookingLoading ? 'Booking...' : 'Confirm booking'}</button>
                  <button className="text-button" type="button" onClick={() => setSelectedLesson(null)}>Cancel</button>
                </div>
              </form>
            )}
            {actionMessage && <div className="action-message" role="status">{actionMessage}<button type="button" onClick={() => setActionMessage('')}>×</button></div>}
          </section>
        )}

        {activeTab === 'payments' && (
          <section className="app-view payment-page" aria-labelledby="payments-view-title">
            <DashboardPageHeading eyebrow="Payments" title="Make a payment" description="Pay for your FirstGear lessons and submit your bank transfer reference." id="payments-view-title" />
            {overview.payments.some((payment) => payment.status === 'pending') && <div className="notification-strip"><div className="notification-bell">!</div><div><strong>Payment required</strong><p>Complete your bank transfer, then submit the reference below.</p></div></div>}
            <div className="payment-panel">
              <div className="bank-details">
                <p className="eyebrow">BANK TRANSFER</p>
                <h3>Pay FirstGear by bank transfer</h3>
                <p className="muted">Use these dummy details for the prototype. Replace them with your real business account before launch.</p>
                <dl>
                  <div><dt>Account name</dt><dd>FirstGear Driving School</dd></div>
                  <div><dt>Sort code</dt><dd>20-45-67</dd></div>
                  <div><dt>Account number</dt><dd>12345678</dd></div>
                  <div><dt>Amount</dt><dd>£45.00 per hour</dd></div>
                </dl>
              </div>
              <form className="payment-reference-form" onSubmit={submitPaymentReference}>
                <label htmlFor="payment-reference">Bank transfer reference</label>
                <input id="payment-reference" value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="e.g. FG-STEVE-001" maxLength={40} />
                <p className="muted">After paying, enter the reference from your bank receipt. FirstGear will verify it before marking the payment as paid.</p>
                <button className="book-button" type="submit" disabled={paymentSubmitting || !overview.payments.some((payment) => payment.status === 'pending' || payment.status === 'submitted')}>{paymentSubmitting ? 'Submitting...' : 'I paid — submit reference'}</button>
                {paymentReferenceStatus && <p className="form-success" role="status">{paymentReferenceStatus}</p>}
              </form>
              <div className="apple-pay-info">
                <strong>Apple Pay</strong>
                <p className="muted">For real Apple Pay, we should connect a Stripe Payment Element and verify payments with a server-side webhook. It cannot be safely enabled with dummy account details.</p>
                <button className="text-button" type="button" disabled>Apple Pay coming soon</button>
              </div>
              <div className="detail-list">{overview.payments.length ? overview.payments.map((payment) => <div className="detail-row" key={payment.id}><span>{new Date(payment.created_at).toLocaleDateString()}</span><strong>£{(payment.amount_cents / 100).toFixed(2)}</strong><span className="status-pill">{payment.status}</span></div>) : <p className="muted">No payment history yet.</p>}</div>
            </div>
          </section>
        )}

        {activeTab === 'activity' && (
          <section className="app-view" aria-labelledby="activity-view-title">
            <DashboardPageHeading eyebrow="Activity" title="Your lessons" description="Track upcoming and completed lessons in one place." id="activity-view-title" />
            <div className="activity-list">
              {overview.bookings.map((booking) => (
                <article className="activity-item" key={booking.id}>
                  <div className="activity-date">{new Date(booking.starts_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</div>
                  <div><h2>{booking.lesson_type}</h2><p>{booking.instructor_name} · {new Date(booking.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div>
                  <span className={`status-pill status-${booking.status}`}>{booking.status}</span>
                </article>
              ))}
              {!overview.bookings.length && <p className="muted">No lessons booked yet.</p>}
            </div>
          </section>
        )}

        {activeTab === 'account' && (
          <section className="app-view" aria-labelledby="account-view-title">
            <DashboardPageHeading eyebrow="Account" title="Your account" description="Manage your FirstGear profile and get support." id="account-view-title" />
            <div className="account-card">
              <div className="large-avatar">{overview.profile?.profile_image ? <img src={overview.profile.profile_image} alt="" /> : 'S'}</div>
              <div><h2>{overview.profile?.display_name || 'Student'}</h2><p>{contact}</p></div>
            </div>
            <div className="account-links">
              <button type="button" onClick={inbox.show}>Inbox <span>›</span></button>
              <button type="button" onClick={() => selectTab('payments')}>Wallet <span>›</span></button>
              <button type="button" onClick={() => showAction('FirstGear help is available from the support centre.')}>Help <span>›</span></button>
              <button type="button" onClick={() => showAction('Safety guidance and driving support are available here.')}>Safety <span>›</span></button>
              <button type="button" onClick={onSignOut}>Sign out <span>›</span></button>
            </div>
            <details className="portal-section"><summary>Notifications</summary><NotificationsPanel /></details>
            <details className="portal-section" id="account-profile"><summary>Edit profile</summary><ProfileEditor profile={overview.profile || {}} endpoint="/api/profiles/account" onSaved={async () => {
              const response = await fetch(`${API_BASE}/api/student/overview`, { credentials: 'include' });
              if (response.ok) setOverview(await response.json());
            }} /></details>
            <details className="portal-section"><summary>Become an instructor</summary>
            {overview.studentApprovalStatus === 'approved' ? <section className="dashboard-panel instructor-application">
              <p className="eyebrow">BECOME AN INSTRUCTOR</p>
              <h2>Apply to teach with FirstGear</h2>
              <p className="muted">Submit your details for superadmin approval before accepting student bookings.</p>
              <form className="profile-form" onSubmit={submitInstructorApplication}>
                <label htmlFor="application-name">Full name</label>
                <input id="application-name" value={instructorApplication.display_name} onChange={(event) => setInstructorApplication({ ...instructorApplication, display_name: event.target.value })} required />
                <label htmlFor="application-phone">Phone number</label>
                <input id="application-phone" type="tel" value={instructorApplication.phone} onChange={(event) => setInstructorApplication({ ...instructorApplication, phone: event.target.value })} />
                <label htmlFor="application-license">Driving licence / ADI number</label>
                <input id="application-license" value={instructorApplication.license_number} onChange={(event) => setInstructorApplication({ ...instructorApplication, license_number: event.target.value })} required />
                <label htmlFor="application-bio">About your experience</label>
                <textarea id="application-bio" rows="3" value={instructorApplication.bio} onChange={(event) => setInstructorApplication({ ...instructorApplication, bio: event.target.value })} />
                <button className="book-button" type="submit" disabled={applicationSaving}>{applicationSaving ? 'Submitting...' : 'Submit application'}</button>
                {applicationStatus && <p className={applicationStatus.startsWith('Application') ? 'form-success' : 'form-error'} role="status">{applicationStatus}</p>}
              </form>
            </section> : <section className="dashboard-panel instructor-application"><p className="eyebrow">INSTRUCTOR APPLICATION</p><h2>Approval required</h2><p className="muted">Only approved student accounts can apply to teach with FirstGear. Contact the superadmin if you need your account reviewed.</p></section>}
            </details>
            {actionMessage && <div className="action-message" role="status">{actionMessage}<button type="button" onClick={() => setActionMessage('')}>×</button></div>}
          </section>
        )}
      </div>
      <nav className="bottom-nav" aria-label="Main navigation">
        <button className={activeTab === 'home' ? 'active' : ''} aria-current={activeTab === 'home' ? 'page' : undefined} type="button" onClick={() => selectTab('home')}>
          <Home className="nav-icon" size={20} strokeWidth={2} aria-hidden="true" /><span>Home</span>
        </button>
        <button className={activeTab === 'book' ? 'active' : ''} aria-current={activeTab === 'book' ? 'page' : undefined} type="button" onClick={() => selectTab('book')}>
          <Plus className="nav-icon" size={20} strokeWidth={2} aria-hidden="true" /><span>Book</span>
        </button>
        <button className={activeTab === 'activity' ? 'active' : ''} aria-current={activeTab === 'activity' ? 'page' : undefined} type="button" onClick={() => selectTab('activity')}>
          <Activity className="nav-icon" size={20} strokeWidth={2} aria-hidden="true" /><span>Activity</span>
        </button>
        <button className={activeTab === 'account' ? 'active' : ''} aria-current={activeTab === 'account' ? 'page' : undefined} type="button" onClick={() => selectTab('account')}>
          <UserRound className="nav-icon" size={20} strokeWidth={2} aria-hidden="true" /><span>Account</span>
        </button>
      </nav>
      <PortalFooter />
    </main>
  );
}
