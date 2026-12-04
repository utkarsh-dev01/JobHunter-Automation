import React, { useEffect, useRef, useState } from 'react';
import { ALEX_AVATAR_URL } from '../data/initialData';
import { ROUTE_META } from '../hooks/useJobHunterStore';
import { AppNotification, NavRoute } from '../types';
import { Icon } from './Icon';

interface LayoutShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  pendingEmailCount: number;
  lastSyncedAgo: string;
  nextScanMinutes: number;
  autoScanEnabled: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  userDisplayName: string;
  userEmail: string;
  userPhotoUrl?: string | null;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ route: NavRoute; label: string; icon: string }> = [
  { route: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { route: 'job-search', label: 'Job Search', icon: 'work_outline' },
  { route: 'recruiter-database', label: 'Recruiter Database', icon: 'group' },
  { route: 'email-automation', label: 'Email Automation', icon: 'mail' },
  { route: 'activity-log', label: 'Activity Log', icon: 'history' },
  { route: 'settings', label: 'Settings', icon: 'settings' },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeRoute,
  onNavigate,
  pendingEmailCount,
  lastSyncedAgo,
  nextScanMinutes,
  autoScanEnabled,
  notifications,
  unreadCount,
  onMarkNotificationRead,
  onMarkAllRead,
  userDisplayName,
  userEmail,
  userPhotoUrl,
  onSignOut,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    if (notifOpen || profileMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notifOpen, profileMenuOpen]);

  const meta = ROUTE_META[activeRoute];
  const resolvedAvatar = userPhotoUrl || ALEX_AVATAR_URL;
  const initials = (userDisplayName || 'AR')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNavClick = (route: NavRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-navy-ground text-on-surface">
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-navy-ground/80 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen ${
          sidebarCollapsed ? 'w-[72px]' : 'w-60'
        } bg-surface-container-low border-r border-outline-variant flex flex-col justify-between transition-all duration-200 shrink-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col">
          <div className="h-16 px-4 border-b border-outline-variant flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded bg-primary flex items-center justify-center shrink-0">
                <Icon name="radar" className="text-on-primary text-[20px]" />
              </div>
              {!sidebarCollapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-title-lg text-on-surface leading-tight whitespace-nowrap">
                    JobHunter
                  </span>
                  <span className="font-label text-label-sm text-cyan-accent leading-tight whitespace-nowrap">
                    Automation
                  </span>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors duration-150 cursor-pointer shrink-0"
            >
              <Icon name="dock_to_left" className="text-[18px]" />
            </button>
          </div>

          <nav aria-label="Main navigation" className="p-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              const isEmail = item.route === 'email-automation';

              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNavClick(item.route)}
                  aria-current={isActive ? 'page' : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`flex items-center ${
                    sidebarCollapsed ? 'justify-center' : 'justify-between'
                  } gap-2 px-3 py-2.5 rounded transition-colors duration-150 cursor-pointer text-left ${
                    isActive
                      ? 'bg-primary-container/50 text-on-primary-container border border-electric-blue/30'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      name={item.icon}
                      filled={isActive}
                      className={`text-[20px] shrink-0 ${
                        isActive ? 'text-electric-blue' : ''
                      }`}
                    />
                    {!sidebarCollapsed && (
                      <span className="font-label text-label-lg whitespace-nowrap truncate">
                        {item.label}
                      </span>
                    )}
                  </span>
                  {!sidebarCollapsed && isEmail && pendingEmailCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-on-primary tabular-nums">
                      <span className="font-label text-label-sm">{pendingEmailCount}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-outline-variant">
          <div
            className={`bg-card-surface border border-outline-variant rounded p-3 flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'gap-2.5'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-on-surface whitespace-nowrap">
                  Firestore Synced
                </span>
                <span className="font-body text-body-sm text-on-surface-variant tabular-nums truncate">
                  {lastSyncedAgo}
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface-container-low border-b border-outline-variant px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container-high text-on-surface-variant border border-outline-variant cursor-pointer shrink-0"
            >
              <Icon name="menu" className="text-[20px]" />
            </button>
            <div className="flex flex-col min-w-0">
              <h1 className="font-headline text-title-lg text-on-surface truncate">
                {meta.title}
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant hidden sm:block truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-outline transition-colors cursor-pointer"
              title="Configure auto-scan interval"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  autoScanEnabled ? 'bg-cyan-accent' : 'bg-on-surface-variant'
                }`}
                aria-hidden="true"
              />
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                {autoScanEnabled ? `Next auto-scan in ${nextScanMinutes}m` : 'Auto-scan paused'}
              </span>
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container-high text-on-surface-variant border border-outline-variant hover:text-on-surface hover:border-outline transition-colors duration-150 cursor-pointer"
              >
                <Icon name="notifications" className="text-[20px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-accent" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-card-surface border border-outline rounded-md shadow-xl p-3 z-30">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant">
                    <span className="font-title text-title-md text-on-surface">
                      Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-label text-label-sm text-cyan-accent tabular-nums">
                        {unreadCount} unread
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="font-label text-label-sm text-on-surface-variant hover:text-on-surface underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <ul className="flex flex-col gap-2 max-h-72 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onMarkNotificationRead(n.id);
                            setNotifOpen(false);
                            onNavigate(n.targetRoute);
                          }}
                          className={`w-full text-left p-2 rounded bg-surface-container-low border transition-colors cursor-pointer ${
                            n.read
                              ? 'border-outline-variant opacity-70'
                              : 'border-outline hover:border-electric-blue/50'
                          }`}
                        >
                          <p className="font-body text-body-sm text-on-surface">{n.message}</p>
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                            {n.timeAgo}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Profile & Account Popover */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2.5 pl-3 border-l border-outline-variant text-left cursor-pointer"
                title="Account & workspace options"
              >
                {avatarFailed ? (
                  <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container border border-outline flex items-center justify-center font-title text-title-md shrink-0">
                    {initials}
                  </div>
                ) : (
                  <img
                    src={resolvedAvatar}
                    alt={userDisplayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-9 h-9 rounded-full object-cover border border-outline shrink-0"
                  />
                )}
                <div className="hidden sm:flex flex-col">
                  <span className="font-title text-title-md text-on-surface leading-tight whitespace-nowrap">
                    {userDisplayName}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant leading-tight whitespace-nowrap">
                    Recruitment Ops
                  </span>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-card-surface border border-outline rounded-md shadow-xl p-3 z-30 flex flex-col gap-2">
                  <div className="pb-2 border-b border-outline-variant">
                    <p className="font-title text-title-md text-on-surface truncate">
                      {userDisplayName}
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {userEmail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onNavigate('settings');
                    }}
                    className="w-full text-left px-2.5 py-2 rounded hover:bg-surface-container-high font-label text-label-lg text-on-surface flex items-center gap-2 cursor-pointer"
                  >
                    <Icon name="settings" className="text-[18px]" />
                    Workspace Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded hover:bg-error-container/50 font-label text-label-lg text-on-error-container flex items-center gap-2 cursor-pointer"
                  >
                    <Icon name="logout" className="text-[18px]" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
};
