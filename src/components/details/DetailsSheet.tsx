import { useCallback, useEffect, useRef, type MouseEvent, type SyntheticEvent } from 'react';
import { useItemLook } from '../../hooks/useItemLook';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { groupColor, groupIcon } from '../../lib/groupLook';
import { trashTimeLeft, TYPES } from '../../lib/items';
import { paintProps } from '../../lib/look';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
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
  useSheetDrag(ref, dismiss);

  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    if (!sheet.open) sheet.showModal();
    sheet.querySelector<HTMLElement>('.close')?.focus();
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
      group.accts.length > 1 ? `${group.accts.length} ${TYPES[group.type].plural.toLowerCase()}` : TYPES[group.type].label,
      group.archived ? 'Archived' : '',
      folders.length === 1 ? `in ${folders[0]}` : folders.length > 1 ? `in ${folders.length} folders` : '',
    ].filter(Boolean).join(', ') + (ui.view === 'trash' ? `. ${trashTimeLeft(group.accts[0])}` : '')
    : '';

  return (
    <dialog ref={ref} className={sheetClosing ? 'sheet closing' : 'sheet'} id="sheet" aria-labelledby="sheetTitle" onCancel={onCancel} onClick={onClick}>
      {group && (
        <>
          <div className="grab" />
          <div className="ph" {...paintProps(look.colors)}>
            <ItemIcon look={look} />
            <div className="t">
              <h3 id="sheetTitle">{group.name}</h3>
              <p>{subtitle}</p>
            </div>
            {ui.view !== 'trash' && <IconButton icon="image" label="Icon and color" onClick={() => ui.openDialog({ kind: 'look', groupKey: group.k })} />}
            <IconButton icon="close" label="Close" extraClass="close" onClick={dismiss} />
          </div>
          <div className="pb">
            {group.accts.length > 1
              ? <Accordion items={group.accts} />
              : <section className="acct"><AccountBody item={group.accts[0]} /></section>}
            {ui.view !== 'archived' && ui.view !== 'trash' && group.type !== 'note' && (
              <Button variant="ghost addmore" icon="plus" onClick={() => ui.openDialog({ kind: 'item', subject: group.name, type: group.type })}>
                {`Add another ${TYPES[group.type].noun} here`}
              </Button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
