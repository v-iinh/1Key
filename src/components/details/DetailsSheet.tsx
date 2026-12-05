import { useCallback, useEffect, useRef, type MouseEvent, type SyntheticEvent } from 'react';
import { useItemLook } from '../../hooks/useItemLook';
import { groupColor, groupIcon } from '../../lib/groupLook';
import { isPhrase, trashTimeLeft, TYPES } from '../../lib/items';
import { paintProps } from '../../lib/look';
import { useVaultUI } from '../../state/vaultUI';
import { IconButton } from '../common/Buttons';
import { Icon } from '../common/Icon';
import { ItemIcon } from '../common/ItemIcon';
import { Accordion } from './Accordion';
import { AccountBody } from './AccountBody';

/**
 * The details of the tile you opened: a panel on the right on desktop, a bottom sheet on phones.
 * It overlays the grid rather than resizing it, and stays open while the vault changes underneath.
 */
export function DetailsSheet() {
  const ui = useVaultUI();
  const { openKey, groups, closeSheet, sheetClosing } = ui;
  const ref = useRef<HTMLDialogElement>(null);
  const group = groups.find(g => g.k === openKey);
  const dismiss = useCallback(() => closeSheet(), [closeSheet]);

  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    if (!sheet.open) sheet.showModal();
    if (window.matchMedia('(pointer: coarse)').matches) sheet.focus({ preventScroll: true });
    else sheet.querySelector<HTMLElement>('.close')?.focus();
    return () => {
      if (sheet.open) sheet.close();
    };
  }, []);

  // The group disappeared (archived, moved out of this page, deleted): close.
  useEffect(() => {
    if (!group) closeSheet();
  }, [group, closeSheet]);

  const look = useItemLook(group?.name ?? '', groupIcon(ui.all, openKey ?? ''), groupColor(ui.all, openKey ?? ''));

  const onCancel = (e: SyntheticEvent) => {
    e.preventDefault(); // Esc: animate out instead of closing at once
    closeSheet();
  };
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target !== ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet();
  };

  const folders = group ? [...new Set(group.accts.map(a => a.folder).filter(Boolean))] : [];
  const subtitle = group
    ? [
      group.accts.length > 1 ? `${group.accts.length} ${TYPES[group.type].plural.toLowerCase()}`
        // recovery items say which kind they are (the Kind field isn't repeated in the details)
        : group.type === 'codes' ? (isPhrase(group.accts[0]) ? 'Recovery phrase' : 'Backup codes') : TYPES[group.type].label,
      group.archived ? 'Archived' : '',
      folders.length === 1 ? `in ${folders[0]}` : folders.length > 1 ? `in ${folders.length} folders` : '',
    ].filter(Boolean).join(', ') + (ui.view === 'trash' ? `. ${trashTimeLeft(group.accts[0])}` : '')
    : '';

  return (
    <dialog ref={ref} className={sheetClosing ? 'sheet closing' : 'sheet'} id="sheet" tabIndex={-1} aria-labelledby="sheetTitle" onCancel={onCancel} onClick={onClick}>
      {group && (
        <>
          <div className="ph" {...paintProps(look.colors)}>
            {/* the icon itself opens Icon and color (not from the Trash) */}
            {ui.view !== 'trash' ? (
              <button type="button" className="ico-btn" aria-label="Change icon and color" title="Change icon and color"
                onClick={() => ui.openDialog({ kind: 'look', groupKey: group.k })}>
                <ItemIcon look={look} />
                <span className="ico-edit" aria-hidden="true"><Icon name="edit" w={2.2} /></span>
              </button>
            ) : <ItemIcon look={look} />}
            <div className="t">
              <h3 id="sheetTitle">{group.name}</h3>
              <p>{subtitle}</p>
            </div>
            {ui.view !== 'archived' && ui.view !== 'trash' && group.type !== 'note' && (
              <IconButton icon="plus" iconProps={{ w: 2, join: false }} label={`Add another ${TYPES[group.type].noun} here`} extraClass="hbtn"
                onClick={() => ui.openDialog({ kind: 'item', subject: group.name, type: group.type })} />
            )}
            <IconButton icon="close" iconProps={{ w: 2, join: false }} label="Close" extraClass="hbtn close" onClick={dismiss} />
          </div>
          <div className="pb">
            {group.accts.length > 1
              ? <Accordion items={group.accts} />
              : <section className="acct"><AccountBody item={group.accts[0]} /></section>}
          </div>
        </>
      )}
    </dialog>
  );
}
