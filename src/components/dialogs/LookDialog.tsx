import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useItemLook } from '../../hooks/useItemLook';
import { useVaultActions } from '../../hooks/useVaultActions';
import { groupColor, groupIcon } from '../../lib/groupLook';
import { iconStatus, loadIcon } from '../../lib/iconCache';
import { groupKey } from '../../lib/items';
import { normalizeHex, normalizeIconUrl, paintProps } from '../../lib/look';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon } from '../common/Icon';
import { ItemIcon } from '../common/ItemIcon';
import { DialogHeader, Modal } from '../common/Modal';

const PREVIEW_DELAY_MS = 350;

/** Icon URL and background color, shared by every item with the same name. */
export function LookDialog({ groupKey: key }: { groupKey: string }) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const members = ui.entries.filter(e => groupKey(e) === key);
  const name = members[0]?.subject.trim() ?? '';
  const [iconText, setIconText] = useState(() => groupIcon(ui.entries, key));
  const [colorText, setColorText] = useState(() => groupColor(ui.entries, key));
  const [previewIcon, setPreviewIcon] = useState(() => normalizeIconUrl(iconText) || '');
  const [iconNote, setIconNote] = useState('');
  const iconRef = useRef<HTMLInputElement>(null);
  const colorRef = useRef<HTMLInputElement>(null);

  // The preview follows the icon URL after a short pause, so it doesn't fetch every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setPreviewIcon(normalizeIconUrl(iconText) || ''), PREVIEW_DELAY_MS);
    return () => clearTimeout(t);
  }, [iconText]);

  useEffect(() => {
    if (!previewIcon || iconStatus(previewIcon) === true) {
      setIconNote('');
      return;
    }
    let alive = true;
    void loadIcon(previewIcon).then(ok => {
      if (alive) setIconNote(ok ? '' : 'That image didn’t load. Check that the link points straight to an image.');
    });
    return () => {
      alive = false;
    };
  }, [previewIcon]);

  const previewColor = normalizeHex(colorText) || '';
  const look = useItemLook(name || '?', previewIcon, previewColor);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const icon = normalizeIconUrl(iconText);
    const color = normalizeHex(colorText);
    if (icon === null) {
      iconRef.current?.setCustomValidity('Use an https:// link to an image, or a data:image URL.');
      iconRef.current?.reportValidity();
      return;
    }
    if (color === null) {
      colorRef.current?.setCustomValidity('Use a hex color such as #24292f.');
      colorRef.current?.reportValidity();
      return;
    }
    void actions.setLook(key, icon, color);
  };

  const reset = () => {
    setIconText('');
    setColorText('');
    setPreviewIcon('');
    iconRef.current?.setCustomValidity('');
    colorRef.current?.setCustomValidity('');
  };

  return (
    <Modal id="lookDlg" titleId="lookTitle" onClose={ui.closeDialog} keepOnceTyped>
      <form id="lookForm" method="dialog" autoComplete="off" onSubmit={submit}>
        <DialogHeader
          titleId="lookTitle"
          title="Icon and color"
          subtitleId="lookSub"
          subtitle={members.length > 1 ? `Shared by all ${members.length} items named “${name}”.` : `For “${name}”. Items you add with this name use it too.`}
          closeId="closeLook"
          onClose={ui.closeDialog}
        />
        <div className="db">
          <h4 className="glabel">Appearance</h4>
          <div className="group"><div className="srow stack">
            <div className="look">
              <div className="fld">
                <label htmlFor="f-icon">Icon URL</label>
                <div className="adorn">
                  <span className="preview" id="f-preview" aria-hidden="true" {...paintProps(look.colors)}><ItemIcon look={look} /></span>
                  <input id="f-icon" ref={iconRef} type="text" inputMode="url" autoCapitalize="off" spellCheck={false} placeholder="https://…/logo.svg"
                    value={iconText} onChange={e => { e.target.setCustomValidity(''); setIconText(e.target.value); }} />
                </div>
              </div>
              <div className="fld">
                <label htmlFor="f-color">Background</label>
                <div className="adorn">
                  <input type="color" id="f-colorpick" aria-label="Pick background color" value={previewColor || '#2a2b30'}
                    onChange={e => { colorRef.current?.setCustomValidity(''); setColorText(e.target.value); }} />
                  <input id="f-color" ref={colorRef} autoCapitalize="off" spellCheck={false} placeholder="#24292f"
                    value={colorText} onChange={e => { e.target.setCustomValidity(''); setColorText(e.target.value); }} />
                  <button className={colorText ? 'xclear' : 'xclear hidden'} type="button" id="f-colorclear" aria-label="Clear color"
                    onClick={() => { setColorText(''); colorRef.current?.focus(); }}>
                    <Icon name="xSmall" />
                  </button>
                </div>
              </div>
            </div>
            <p className="note" id="f-iconNote" role="status">{iconNote}</p>
          </div></div>
        </div>
        <div className="df">
          <Button variant="ghost" className="df-left" id="lookReset" icon="restore" onClick={reset}>Reset</Button>
          <Button variant="ghost" id="cancelLook" icon="x" onClick={ui.closeDialog}>Cancel</Button>
          <Button type="submit" icon="check">Save</Button>
        </div>
      </form>
    </Modal>
  );
}
