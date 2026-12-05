import { useEffect, useState, type ReactNode } from 'react';
import { useConsoleBadge } from '../../hooks/useNoticeBadge';
import { activityStore, clearActivity, MAX_ACTIVITY } from '../../lib/activity';
import { markAlertsSeen, type VaultAlert } from '../../lib/alerts';
import { useStore } from '../../lib/createStore';
import { groupKey } from '../../lib/items';
import { clearNotices, markNoticesRead, noticesStore, type Notice } from '../../lib/notices';
import { plural, timeAgo } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon } from '../common/Icon';
import { DialogHeader, Modal } from '../common/Modal';

export type ConsoleTab = 'notifications' | 'errors' | 'activity';

const exactTime = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const noticeId = (n: Notice) => `${n.title}\n${n.detail}`;

function Empty({ children }: { children: ReactNode }) {
  return <li className="nempty">{children}</li>;
}

/** Notifications about your items: expired, expiring soon, leaving the Trash. Opening the tab marks them seen. */
function NotificationsTab({ alerts, onOpen }: { alerts: VaultAlert[]; onOpen: (alert: VaultAlert) => void }) {
  useEffect(() => markAlertsSeen(alerts), [alerts]);
  if (!alerts.length) return <ul className="nlist"><Empty>Nothing needs your attention. Items that expire (cards, or any item with an Expires field) show up here 90 days ahead.</Empty></ul>;
  return (
    <ul className="nlist" id="alertList">
      {alerts.map(a => (
        <li key={a.id} className={`nitem ${a.level}`}>
          <button type="button" className="nitem-btn" onClick={() => onOpen(a)}>
            <span className="lv" />
            <div className="nb">
              <div className="nt">{a.title}</div>
              <div className="nd">{a.detail}</div>
            </div>
            <span className="nitem-go" aria-hidden="true"><Icon name="arrowRight" w={2} /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Problems from Firebase, the console and icon links, this session only. Opening the tab marks them read. */
function ErrorsTab() {
  const notices = useStore(noticesStore);
  const [newOnOpen] = useState(() => new Set(noticesStore.get().filter(n => !n.read).map(noticeId)));
  useEffect(() => {
    markNoticesRead();
    return markNoticesRead;
  }, []);
  if (!notices.length) return <ul className="nlist"><Empty>No problems so far. Errors from Firebase, the browser console and icon links show up here.</Empty></ul>;
  return (
    <ul className="nlist" id="nlist">
      {notices.map(n => (
        <li key={noticeId(n)} className={`nitem ${n.level}${!n.read || newOnOpen.has(noticeId(n)) ? ' unread' : ''}`}>
          <span className="lv" />
          <div className="nb">
            <div className="nt">{n.title}</div>
            {n.detail && <div className="nd">{n.detail}</div>}
            <div className="nm2" title={exactTime(n.at)}>{timeAgo(n.at)}{n.count > 1 ? `, ${n.count} times` : ''}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** What happened in the vault on this device, newest first. */
function ActivityTab() {
  const activity = useStore(activityStore);
  if (!activity.length) return <ul className="nlist"><Empty>Unlocks, password changes, edits, imports and other changes made on this device show up here.</Empty></ul>;
  return (
    <ul className="nlist" id="activityList">
      {activity.map((a, i) => (
        <li key={`${a.at}-${i}`} className="nitem act">
          <span className="act-i"><Icon name={a.icon} /></span>
          <div className="nb">
            <div className="nt">{a.text}</div>
            <div className="nm2" title={exactTime(a.at)}>{timeAgo(a.at)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Notifications about your items, errors from Firebase and the browser, and this device's activity. */
export function ConsoleDialog({ tab: initialTab }: { tab?: ConsoleTab }) {
  const ui = useVaultUI();
  const badge = useConsoleBadge();
  const notices = useStore(noticesStore);
  const activity = useStore(activityStore);
  // open on whatever is new: notifications first, then errors
  const [tab, setTab] = useState<ConsoleTab>(() => initialTab ?? (badge.unseenAlerts ? 'notifications' : badge.unreadErrors ? 'errors' : 'notifications'));

  const openAlert = (alert: VaultAlert) => {
    ui.closeDialog();
    if (alert.view && alert.view !== ui.view) ui.setView(alert.view);
    if (alert.item) requestAnimationFrame(() => ui.openSheet(groupKey(alert.item!)));
  };

  const tabs: { k: ConsoleTab; label: string; count?: number; urgent?: boolean }[] = [
    { k: 'notifications', label: 'Notifications', count: badge.unseenAlerts, urgent: badge.alerts.some(a => a.level === 'error') },
    { k: 'errors', label: 'Errors', count: badge.unreadErrors, urgent: true },
    { k: 'activity', label: 'Activity' },
  ];
  const subtitle = tab === 'notifications'
    ? (badge.alerts.length ? plural(badge.alerts.length, 'notification', 'notifications') : 'Expiring items and other things to look at.')
    : tab === 'errors'
      ? (notices.length ? `${plural(notices.length, 'error or warning', 'errors and warnings')} this session` : 'Problems from Firebase, the browser and icons.')
      : `The last ${MAX_ACTIVITY} things that happened on this device, encrypted with your vault.`;

  return (
    <Modal id="console" titleId="consoleTitle" onClose={ui.closeDialog}>
      <DialogHeader titleId="consoleTitle" title="Console" subtitleId="consoleSub" subtitle={subtitle} closeId="closeConsole" onClose={ui.closeDialog} />
      <div className="ctabs-wrap">
        <div className="ctabs" role="tablist" aria-label="Console">
          {tabs.map(t => (
            <button key={t.k} type="button" role="tab" id={`ctab-${t.k}`} aria-selected={tab === t.k} aria-controls="consolePanel" onClick={() => setTab(t.k)}>
              <span>{t.label}</span>
              {!!t.count && <span className={t.urgent ? 'ctab-n' : 'ctab-n info'}>{t.count > 99 ? '99+' : t.count}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="db" id="consolePanel" role="tabpanel" aria-labelledby={`ctab-${tab}`}>
        {tab === 'notifications' && <NotificationsTab alerts={badge.alerts} onOpen={openAlert} />}
        {tab === 'errors' && <ErrorsTab />}
        {tab === 'activity' && <ActivityTab />}
      </div>
      <div className="df">
        {tab === 'errors' && <Button variant="ghost" className="df-left" icon="xcircle" disabled={!notices.length} onClick={clearNotices}>Clear errors</Button>}
        {tab === 'activity' && <Button variant="ghost" className="df-left" icon="xcircle" disabled={!activity.length} onClick={clearActivity}>Clear activity</Button>}
        <Button id="consoleDone" icon="check" onClick={ui.closeDialog}>Done</Button>
      </div>
    </Modal>
  );
}
