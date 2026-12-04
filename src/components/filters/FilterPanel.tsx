import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { useFitToWindow } from '../../hooks/useFitToWindow';
import {
  activeChecks, filterCount, FLAGS, folderOf, groupKeyCount, hasAnyFilter, inCurrentView, isArchivedMode, passesFilters,
  SORTS, tilesFor, toggled, type FilterState,
} from '../../lib/filters';
import { TYPE_ORDER, TYPES, typeOf } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon, type IconName } from '../common/Icon';
import { DialogHeader } from '../common/Modal';

function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="sec">
      <h4>{title}{extra}</h4>
      {children}
    </section>
  );
}

interface ChipProps {
  label: string;
  icon?: IconName;
  count?: number;
  on: boolean;
  radio?: boolean;
  onClick: () => void;
}

function Chip({ label, icon, count, on, radio = false, onClick }: ChipProps) {
  const state = radio ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on };
  return (
    <button className={count === 0 ? 'chip2 zero' : 'chip2'} type="button" {...state} onClick={onClick}>
      {icon && <Icon name={icon} />}
      <span className="t">{label}</span>
      {count != null && <span className="c">{count}</span>}
    </button>
  );
}

/** The Filter dropdown (a bottom sheet on phones). Changes apply as you make them; counts show what each leaves. */
export function FilterPanel() {
  const ui = useVaultUI();
  const { context, view, filters, setFilters, clearFilters, filterOpen, setFilterOpen, groups, folders } = ui;
  const bodyRef = useRef<HTMLDivElement>(null);
  const folder = folderOf(view);
  const update = (change: (f: FilterState) => FilterState) => setFilters(change);
  useFitToWindow(filterOpen, 'filterPop', 'filterBtn');

  useEffect(() => {
    if (filterOpen) document.getElementById('fpClose')?.focus();
  }, [filterOpen]);

  const close = () => {
    setFilterOpen(false);
    document.getElementById('filterBtn')?.focus();
  };

  const shown = groups.reduce((n, g) => n + g.accts.length, 0);
  const total = context.entries.filter(e => inCurrentView(e, view, filters)).length;
  const archivedSuffix = folder && isArchivedMode(view, filters) ? ' archived' : '';
  const subtitle = hasAnyFilter(view, filters) ? `Showing ${shown} of ${total}${archivedSuffix} items` : `Showing all ${total}${archivedSuffix} items`;
  const checks = activeChecks(filters);
  let lastGroup = '';

  return (
    <div className={filterOpen ? 'filterpop' : 'filterpop hidden'} id="filterPop" role="dialog" aria-labelledby="fpTitle">
      <DialogHeader titleId="fpTitle" title="Filters" subtitleId="fpSub" subtitle={subtitle} closeId="fpClose" onClose={close} />
      <div className="db" id="fpBody" ref={bodyRef}>
        {filterOpen && (
          <>
            <Section title="Type">
              <div className="chips2">
                {TYPE_ORDER.map(t => (
                  <Chip key={t} label={TYPES[t].short ?? TYPES[t].plural} icon={TYPES[t].icon} on={filters.types.has(t)}
                    count={tilesFor(context, 'types', e => typeOf(e) === t)}
                    onClick={() => update(f => ({ ...f, types: toggled(f.types, t) }))} />
                ))}
              </div>
            </Section>

            {!folder && folders.length > 0 && (
              <Section title="Folder">
                <div className="chips2">
                  {[...folders, ''].map(name => (
                    <Chip key={name || '(none)'} label={name || 'No folder'} icon={name ? 'folder' : 'folderOut'} on={filters.folders.has(name)}
                      count={tilesFor(context, 'folders', e => (e.folder ?? '') === name)}
                      onClick={() => update(f => ({ ...f, folders: toggled(f.folders, name) }))} />
                  ))}
                </div>
              </Section>
            )}

            <Section
              title="Show only"
              extra={checks.length > 1 && (
                <span className="mini" role="group" aria-label="Match">
                  {(['all', 'any'] as const).map(m => (
                    <button key={m} type="button" aria-pressed={filters.match === m} onClick={() => update(f => ({ ...f, match: m }))}>
                      {m === 'all' ? 'Match all' : 'Match any'}
                    </button>
                  ))}
                </span>
              )}
            >
              <div className="checks">
                {FLAGS.filter(flag => !flag.folderOnly || folder).map(flag => {
                  const count = flag.k === 'archived'
                    ? groupKeyCount(context.entries.filter(e => e.archived && !e.deletedAt && e.folder === folder && passesFilters(e, context, 'flags')))
                    : tilesFor(context, 'flags', context.tests[flag.k]);
                  const header = flag.group !== lastGroup ? flag.group : null;
                  lastGroup = flag.group;
                  return (
                    <Fragment key={flag.k}>
                      {header && <div className="fgroup">{header}</div>}
                      <label className={count === 0 ? 'check zero' : 'check'}>
                        <input type="checkbox" checked={filters.flags.has(flag.k)} onChange={e => update(f => ({ ...f, flags: toggled(f.flags, flag.k, e.target.checked) }))} />
                        <span className="t">{flag.label}{flag.hint && <small>{flag.hint}</small>}</span>
                        <span className="c">{count}</span>
                      </label>
                    </Fragment>
                  );
                })}
              </div>
            </Section>

            <Section title="Sort">
              <div className="chips2" role="radiogroup" aria-label="Sort">
                {SORTS.map(s => (
                  <Chip key={s.k} label={s.label} icon={s.icon} radio on={filters.sort === s.k} onClick={() => update(f => ({ ...f, sort: s.k }))} />
                ))}
              </div>
            </Section>
          </>
        )}
      </div>
      <div className="df">
        <Button variant="ghost" className="df-left" id="fpClear" icon="xcircle" disabled={!filterCount(view, filters)} onClick={clearFilters}>Clear all</Button>
        <Button id="fpDone" icon="check" onClick={close}>{shown === 1 ? 'Show 1 item' : `Show ${shown} items`}</Button>
      </div>
    </div>
  );
}
