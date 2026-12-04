import { cardBrand, fieldValue, maskedCardNumber, type VaultItem } from '../../lib/items';
import { colorsFor, monogramColors, paintProps } from '../../lib/look';

/** A card picture at the top of a payment card: brand, last four digits, holder and expiry. */
export function CardFace({ item }: { item: VaultItem }) {
  const colors = item.color ? colorsFor(item.color) : monogramColors(item.subject);
  return (
    <div className="cardface" aria-hidden="true" {...paintProps(colors)}>
      <div className="cf-top">
        <span className="cf-chip" />
        <span className="cf-brand">{cardBrand(fieldValue(item, 'number')) || item.subject}</span>
      </div>
      <div className="cf-num">{maskedCardNumber(item)}</div>
      <div className="cf-bot">
        <span>{fieldValue(item, 'holder') || '\u00a0'}</span>
        <span className="cf-exp">{fieldValue(item, 'exp')}</span>
      </div>
    </div>
  );
}
