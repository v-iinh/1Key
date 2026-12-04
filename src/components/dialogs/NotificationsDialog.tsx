import { useEffect, useState } from 'react';
import { useStore } from '../../lib/createStore';
import { clearNotices, markNoticesRead, noticesStore, type Notice } from '../../lib/notices';
import { plural, timeAgo } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { DialogHeader, Modal } from '../common/Modal';

const noticeId = (n: Notice) => `${n.title}\n${n.detail}`;

/** Problems from Firebase, the console and icon links, this session only. Opening it marks them read. */
export function NotificationsDialog() {
  const ui = useVaultUI();
  const notices = useStore(noticesStore);
  // Keep showing which ones were new when the dialog opened, even though opening marks them read.
  const [newOnOpen] = useState(() => new Set(noticesStore.get().filter(n => !n.read).map(noticeId)));

  useEffect(() => {
    markNoticesRead();
    return markNoticesRead;
  }, []);

  return (
    <Modal id="notif" titleId="notifTitle" onClose={ui.closeDialog}>
      <DialogHeader
        titleId="notifTitle"
        title="Notifications"
        subtitleId="notifSub"
        subtitle={notices.length ? `${plural(notices.length, 'notification', 'notifications')} this session` : 'Problems from Firebase, the console and icons appear here.'}
        closeId="closeNotif"
        onClose={ui.closeDialog}
      />
      <div className="db">
        <ul className="nlist" id="nlist">
          {!notices.length && <li className="nempty">No problems so far. Errors from Firebase, the console and icon links show up here.</li>}
          {notices.map(n => {
            const unread = !n.read || newOnOpen.has(noticeId(n));
            return (
              <li key={noticeId(n)} className={`nitem ${n.level}${unread ? ' unread' : ''}`}>
                <span className="lv" />
                <div className="nb">
                  <div className="nt">{n.title}</div>
                  {n.detail && <div className="nd">{n.detail}</div>}
                  <div className="nm2">{timeAgo(n.at)}{n.count > 1 ? `, ${n.count} times` : ''}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="df">
        <Button variant="ghost" className="df-left" id="notifClear" icon="xcircle" disabled={!notices.length} onClick={clearNotices}>Clear all</Button>
        <Button id="notifDone" icon="check" onClick={ui.closeDialog}>Done</Button>
      </div>
    </Modal>
  );
}
