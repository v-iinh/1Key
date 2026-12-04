import type { ItemLook } from '../../hooks/useItemLook';

/** The square that shows an item's icon or initials. Its parent paints the colors (see paintProps). */
export function ItemIcon({ look }: { look: ItemLook }) {
  return (
    <span className="ico" aria-hidden="true" data-mode={look.mode}>
      {look.mode === 'img'
        ? <img key={look.icon} src={look.icon} alt="" decoding="async" referrerPolicy="no-referrer" onError={look.onImageError} />
        : look.initials}
    </span>
  );
}
