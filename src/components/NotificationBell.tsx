import { useState, useEffect, useRef } from 'react';
import { Icon } from './Icon';
import { NotificationPanel } from './NotificationPanel';
import { getStoredNotifications } from '../lib/notifications';

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const update = () => {
      const items = getStoredNotifications();
      setUnreadCount(items.filter((n) => !n.read).length);
    };
    update();
    window.addEventListener('notifications:changed', update);
    return () => window.removeEventListener('notifications:changed', update);
  }, []);

  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);

  function close() {
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="notification-bell-wrapper">
      <button
        ref={triggerRef}
        type="button"
        className={`workspace-topbar__notifications ${unreadCount > 0 ? 'has-unread' : ''}`}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        title="Notifications"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Icon name="bell" size={19} />
        {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{badgeText}</span>}
      </button>
      <NotificationPanel isOpen={isOpen} onClose={close} />
    </div>
  );
}
