import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';

/** Grid / list switch (shown in the header on desktop, in the top bar on phones). */
export function LayoutToggle() {
  const { layout, setLayout } = useVaultUI();
  return (
    <div className="seg" role="group" aria-label="Layout">
      <button type="button" data-layout="grid" aria-pressed={layout === 'grid'} aria-label="Grid" title="Grid" onClick={() => setLayout('grid')}>
        <Icon name="layoutGrid" />
      </button>
      <button type="button" data-layout="list" aria-pressed={layout === 'list'} aria-label="List" title="List" onClick={() => setLayout('list')}>
        <Icon name="layoutList" />
      </button>
    </div>
  );
}
