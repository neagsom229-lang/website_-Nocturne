import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { apiUrl, apiCredentials } from '../lib/apiBase';
import { useFocusTrap } from '../lib/useFocusTrap';

type SessionItem = {
  id: string | number;
  device?: string;
  isCurrent?: boolean;
  ip?: string;
  lastUsedAt?: string;
};

type ActivityItem = {
  id: string | number;
  eventType?: string;
  ip?: string;
  userAgent?: string;
  createdAt?: string;
};

export function SettingsSecurity() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState({ type: '', text: '' });
  const [changingPassword, setChangingPassword] = useState(false);

  // Change email state
  const [newEmail, setNewEmail] = useState('');
  const [emailMessage, setEmailMessage] = useState({ type: '', text: '' });
  const [changingEmail, setChangingEmail] = useState(false);

  // Delete account state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const deleteDialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(deleteDialogRef, showDeleteModal);

  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape' && !deleting) setShowDeleteModal(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDeleteModal, deleting]);

  useEffect(() => {
    loadSecurityData();
  }, []);

  async function loadSecurityData() {
    try {
      const [sessRes, actRes] = await Promise.all([
        fetch(apiUrl('/api/auth/sessions'), { credentials: apiCredentials() }),
        fetch(apiUrl('/api/auth/activity'), { credentials: apiCredentials() })
      ]);
      if (sessRes.ok) {
        const data = await sessRes.json();
        setSessions(data.sessions || []);
      }
      if (actRes.ok) {
        const data = await actRes.json();
        setActivity(data.events || []);
      }
    } catch (err) {
      console.error('Failed to load security data:', err);
    } finally {
      setLoadingSessions(false);
    }
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setChangingPassword(true);
    setPasswordMessage({ type: '', text: '' });
    try {
      const res = await fetch(apiUrl('/api/auth/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
        credentials: apiCredentials(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to change password');
      setPasswordMessage({ type: 'success', text: 'Password changed successfully. All other sessions have been signed out.' });
      setCurrentPassword('');
      setNewPassword('');
      loadSecurityData();
    } catch (err: unknown) {
      setPasswordMessage({ type: 'error', text: (err as Error)?.message || 'Failed to change password' });
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleEmailChange(e: React.FormEvent) {
    e.preventDefault();
    setChangingEmail(true);
    setEmailMessage({ type: '', text: '' });
    try {
      const res = await fetch(apiUrl('/api/auth/change-email'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newEmail }),
        credentials: apiCredentials(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to request email change');
      setEmailMessage({ type: 'success', text: 'Check your new email inbox to confirm the change.' });
      setNewEmail('');
    } catch (err: unknown) {
      setEmailMessage({ type: 'error', text: (err as Error)?.message || 'Failed to request email change' });
    } finally {
      setChangingEmail(false);
    }
  }

  async function handleRevokeOthers() {
    try {
      const res = await fetch(apiUrl('/api/auth/sessions/revoke-others'), {
        method: 'POST',
        credentials: apiCredentials(),
      });
      if (res.ok) {
        loadSecurityData();
      }
    } catch (err) {
      console.error('Failed to revoke sessions:', err);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await fetch(apiUrl('/api/users/me'), {
        method: 'DELETE',
        credentials: apiCredentials(),
      });
      if (res.ok) {
        await signOut();
        navigate('/');
      }
    } catch (err) {
      console.error('Failed to delete account:', err);
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
    }
  }

  return (
    <div className="settings-security">
      <div className="settings-security__header">
        <div>
          <h1 className="t-h1 settings-security__title">Account Security</h1>
          <p className="t-small t-mute">Manage your password, email, active sessions, and security log.</p>
        </div>
        <Link to="/settings" className="btn settings-security__back">
          Back to Settings
        </Link>
      </div>

      {/* Change Password */}
      <section className="auth-card settings-security__card">
        <h2 className="t-h2 settings-security__card-title">Change Password</h2>
        {passwordMessage.text && (
          <p role={passwordMessage.type === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ color: passwordMessage.type === 'success' ? 'var(--tp-ok)' : undefined }} className={passwordMessage.type === 'error' ? 'auth-form__error' : 't-small settings-security__message'}>
            {passwordMessage.text}
          </p>
        )}
        <form onSubmit={handlePasswordChange} className="settings-security__form">
          <div>
            <label className="auth-label" htmlFor="currentPassword">Current Password</label>
            <input
              id="currentPassword"
              type="password"
              required
              className="input auth-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="auth-label" htmlFor="newPasswordSec">New Password (8-128 chars, 1 number/symbol)</label>
            <input
              id="newPasswordSec"
              type="password"
              required
              className="input auth-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn--primary settings-security__submit" disabled={changingPassword}>
            {changingPassword ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </section>

      {/* Change Email */}
      <section className="auth-card settings-security__card">
        <h2 className="t-h2 settings-security__card-title">Change Email</h2>
        <p className="t-small t-mute settings-security__message">Current email: <strong>{user?.email}</strong> {user?.emailChangePending && <span className="settings-security__pending">(Change pending confirmation)</span>}</p>
        {emailMessage.text && (
          <p role={emailMessage.type === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ color: emailMessage.type === 'success' ? 'var(--tp-ok)' : undefined }} className={emailMessage.type === 'error' ? 'auth-form__error' : 't-small settings-security__message'}>
            {emailMessage.text}
          </p>
        )}
        <form onSubmit={handleEmailChange} className="settings-security__form">
          <div>
            <label className="auth-label" htmlFor="newEmail">New Email Address</label>
            <input
              id="newEmail"
              type="email"
              required
              className="input auth-input"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new@example.com"
            />
          </div>
          <button type="submit" className="btn btn--primary settings-security__submit" disabled={changingEmail}>
            {changingEmail ? 'Sending confirmation…' : 'Change Email'}
          </button>
        </form>
      </section>

      {/* Active Sessions */}
      <section className="auth-card settings-security__card">
        <div className="settings-security__sessions-head">
          <h2 className="t-h2 settings-security__card-title settings-security__card-title--tight">Active Sessions</h2>
          {sessions.length > 1 && (
            <button type="button" className="btn settings-security__revoke" onClick={() => void handleRevokeOthers()}>
              Sign out all other sessions
            </button>
          )}
        </div>
        {loadingSessions ? (
          <p className="t-small t-mute">Loading sessions…</p>
        ) : sessions.length === 0 ? (
          <p className="t-small t-mute">No active sessions found.</p>
        ) : (
          <div className="settings-security__list">
            {sessions.map((s) => (
              <div key={s.id} className="settings-security__item">
                <div>
                  <div className="settings-security__device">
                    {s.device}
                    {s.isCurrent && <span className="badge settings-security__badge">This device</span>}
                  </div>
                  <div className="t-small t-mute settings-security__meta">IP: {s.ip} • Last active: {new Date(s.lastUsedAt ?? Date.now()).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Activity Log */}
      <section className="auth-card" style={{ maxWidth: '100%', marginBottom: '24px', padding: '24px' }}>
        <h2 className="t-h2 settings-security__card-title">Recent Security Activity</h2>
        {activity.length === 0 ? (
          <p className="t-small t-mute">No recent security events logged.</p>
        ) : (
          <div className="settings-security__activity">
            {activity.map((ev) => (
              <div key={ev.id} className="settings-security__event">
                <div>
                  <strong className="settings-security__event-type">{(ev.eventType ?? '').replaceAll('_', ' ')}</strong>
                  <div className="t-small t-mute">{ev.ip || 'Unknown IP'} • {ev.userAgent ? ev.userAgent.substring(0, 40) : 'Browser'}</div>
                </div>
                <div className="t-small t-mute">{new Date(ev.createdAt ?? Date.now()).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Delete Account */}
      <section className="auth-card settings-security__card settings-security__card--danger">
        <h2 className="t-h2 settings-security__card-title settings-security__card-title--danger">Delete Account</h2>
        <p className="t-small t-mute settings-security__message">Permanently deactivate your Nocturne account and remove your personal data.</p>
        <button type="button" className="btn settings-security__delete-btn" onClick={() => setShowDeleteModal(true)}>
          Delete Account…
        </button>
      </section>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="settings-security__modal-backdrop" role="presentation" onClick={() => { if (!deleting) setShowDeleteModal(false); }}>
          <div ref={deleteDialogRef} role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="settings-security__modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="delete-account-title" className="t-h3 settings-security__modal-title">Are you absolutely sure?</h3>
            <p className="t-small t-mute settings-security__message">This action cannot be undone. Type <strong>DELETE</strong> below to confirm.</p>
            <input
              type="text"
              className="input auth-input settings-security__modal-input"
              aria-label="Type DELETE to confirm account deletion"
              placeholder="Type DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <div className="settings-security__modal-actions">
              <button type="button" className="btn" onClick={() => setShowDeleteModal(false)} disabled={deleting}>Cancel</button>
              <button
                type="button"
                className="btn settings-security__modal-delete"
                disabled={deleteConfirmText !== 'DELETE' || deleting}
                onClick={() => void handleDeleteAccount()}
              >
                {deleting ? 'Deleting…' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
