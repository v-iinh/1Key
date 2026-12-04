import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useFitToWindow } from '../../hooks/useFitToWindow';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import {
  activeChecks, filterCount, FLAGS, folderOf, groupKeyCount, hasAnyFilter, inCurrentView, isArchivedMode, passesFilters,
  SORTS, tilesFor, toggled, type FilterState, type FlagKey,
} from '../../lib/filters';
import { TYPE_ORDER, TYPES, typeOf, type ItemType } from '../../lib/items';
import { byUse } from '../../lib/usage';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon, type IconName } from '../common/Icon';
import { DialogHeader, Modal } from '../common/Modal';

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
/** The order of each section's options, most items first. */
interface SectionOrder {
  types: ItemType[];
  folders: string[];
  flags: FlagKey[];
}

/**
 * The Filter panel: a dropdown under the Filter button on desktop, a bottom-sheet window on phones (the same as
 * every other window there). Changes apply as you make them; each option shows how many tiles it would leave.
 */
export function FilterPanel() {
  const ui = useVaultUI();
  const { context, view, filters, setFilters, clearFilters, filterOpen, setFilterOpen, groups, folders } = ui;
  const phone = useMediaQuery(PHONE_QUERY);
  const folder = folderOf(view);
  const update = (change: (f: FilterState) => FilterState) => setFilters(change);
  useFitToWindow(filterOpen && !phone, 'filterPop', 'filterBtn');

  const typeCount = (t: ItemType) => tilesFor(context, 'types', e => typeOf(e) === t);
  const folderCount = (name: string) => tilesFor(context, 'folders', e => (e.folder ?? '') === name);
  const flagCount = (k: FlagKey) => k === 'archived'
    ? groupKeyCount(context.entries.filter(e => e.archived && !e.deletedAt && e.folder === folder && passesFilters(e, context, 'flags')))
    : tilesFor(context, 'flags', context.tests[k]);
  const flagList = FLAGS.filter(flag => !flag.folderOnly || folder);

  // Each section lists its options by how many items fit them, most first. The order is worked out when the panel
  // opens (or the page changes), so options don't jump around while you tap them.
  const [order, setOrder] = useState<SectionOrder | null>(null);
  useEffect(() => {
    if (!filterOpen) {
      setOrder(null);
      return;
    }
    const groupsOf = [...new Set(flagList.map(f => f.group))];
    const groupTotal = (g: string) => flagList.filter(f => f.group === g).reduce((n, f) => n + flagCount(f.k), 0);
    setOrder({
      types: byUse(TYPE_ORDER, typeCount),
      folders: byUse([...folders, ''], folderCount),
      flags: byUse(groupsOf, groupTotal).flatMap(g => byUse(flagList.filter(f => f.group === g), f => flagCount(f.k))).map(f => f.k),
    });
  }, [filterOpen, view]); // eslint-disable-line react-hooks/exhaustive-deps -- only on open: see above

  useEffect(() => {
    if (filterOpen && !phone) document.getElementById('fpClose')?.focus();
  }, [filterOpen, phone]);

  const close = () => {
    setFilterOpen(false);
    document.getElementById('filterBtn')?.focus();
  };

  const shown = groups.reduce((n, g) => n + g.accts.length, 0);
  const total = context.entries.filter(e => inCurrentView(e, view, filters)).length;
  const archivedSuffix = folder && isArchivedMode(view, filters) ? ' archived' : '';
  const subtitle = hasAnyFilter(view, filters) ? `Showing ${shown} of ${total}${archivedSuffix} items` : `Showing all ${total}${archivedSuffix} items`;
  const checks = activeChecks(filters);
  const typeList = order?.types ?? TYPE_ORDER;
  const folderList = order?.folders ?? [...folders, ''];
  const orderedFlags = (order?.flags ?? flagList.map(f => f.k)).map(k => flagList.find(f => f.k === k)).filter((f): f is (typeof flagList)[number] => !!f);
  let lastGroup = '';

  const content = (
    <>
      <DialogHeader titleId="fpTitle" title="Filters" subtitleId="fpSub" subtitle={subtitle} closeId="fpClose" onClose={close} />
      <div className="db" id="fpBody">
        {filterOpen && (
          <>
            <Section title="Type">
              <div className="chips2">
                {typeList.map(t => (
                  <Chip key={t} label={TYPES[t].short ?? TYPES[t].plural} icon={TYPES[t].icon} on={filters.types.has(t)} count={typeCount(t)}
                    onClick={() => update(f => ({ ...f, types: toggled(f.types, t) }))} />
                ))}
              </div>
            </Section>

            {!folder && folders.length > 0 && (
              <Section title="Folder">
                <div className="chips2">
                  {folderList.filter(name => !name || folders.includes(name)).map(name => (
                    <Chip key={name || '(none)'} label={name || 'No folder'} icon={name ? 'folder' : 'folderOut'} on={filters.folders.has(name)} count={folderCount(name)}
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
                {orderedFlags.map(flag => {
                  const count = flagCount(flag.k);
                  const header = flag.group !== lastGroup ? flag.group : null;
                  lastGroup = flag.group;
                  return (
                    <Fragment key={flag.k}>
                      {header && <div className="fgroup">{header}</div>}
                      <label className={count === 0 ? 'check zero' : 'check'}>
                        <input type="checkbox" checked={filters.flags.has(flag.k)}
                          onChange={e => update(f => ({ ...f, flags: toggled(f.flags, flag.k, e.target.checked) }))} />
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
                {SORTS.map(x => (
                  <Chip key={x.k} label={x.label} icon={x.icon} radio on={filters.sort === x.k} onClick={() => update(f => ({ ...f, sort: x.k }))} />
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
    </>
  );

  if (phone) {
    // a real window, like Settings, Database and the rest: pinned to the bottom, header and buttons fixed, body scrolls
    return filterOpen ? <Modal id="filterPop" titleId="fpTitle" onClose={() => setFilterOpen(false)}>{content}</Modal> : null;
  }
  return (
    <div className={filterOpen ? 'filterpop' : 'filterpop hidden'} id="filterPop" role="dialog" aria-labelledby="fpTitle">
      {content}
    </div>
  );
}
