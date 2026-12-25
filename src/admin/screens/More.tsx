import { navAreasFor } from '../../lib/admin/accounts/access';
import { hashFor, NAV_GROUPS, ROUTE_NOTE, ROUTE_TITLE, TAB_ROUTES, type AdminRoute } from '../messages';
import { cardCls, Icon, useAdmin } from '../ui';

/** Everything that is not a tab of the owner's bottom bar; the two tournament areas stay listed for organizers and scorers. */
const ITEMS: AdminRoute[] = NAV_GROUPS.flatMap((g) => g.routes).filter((r) => r === 'competitions' || r === 'scoring' || !TAB_ROUTES.includes(r));

/** The More list for a role: every item for the owner; for anyone else only the areas their role may open (accounts/access.ts). */
export function moreItemsFor(role: Parameters<typeof navAreasFor>[0]): AdminRoute[] {
  const areas = navAreasFor(role);
  return areas === null ? ITEMS : ITEMS.filter((r) => areas.includes(r));
}

export function More() {
  const { actor } = useAdmin();
  const items = moreItemsFor(actor.role);
  return (
    <div className="flex flex-col gap-6">
      {NAV_GROUPS.map((g) => ({ title: g.title, routes: g.routes.filter((r) => items.includes(r)) })).filter((g) => g.routes.length > 0).map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="mb-3 text-h4 font-bold text-heading">{g.title}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.routes.map((r) => (
              <li key={r}>
                <a href={hashFor(r)} className={`${cardCls} ps-admin-linkcard h-full`}>
                  <span className="min-w-0">
                    <span className="block text-body font-bold text-heading">{ROUTE_TITLE[r]}</span>
                    <span className="block text-small text-fg-muted">{ROUTE_NOTE[r]}</span>
                  </span>
                  <Icon name="chevronRight" size={20} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
