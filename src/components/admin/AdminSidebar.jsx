import { LogOut, X } from 'lucide-react';
import { BrandHeader } from '../BrandHeader';
import { ADMIN_NAV_GROUPS } from '../../data/adminNavigation';

/**
 * Admin navigation sidebar with brand, grouped ERP navigation,
 * and admin profile footer.
 */
export function AdminSidebar({
  activeNav,
  onSelectNav,
  adminName,
  adminInitials,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) {
  const handleSelect = (id) => {
    onSelectNav(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Admin navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Brand + Mobile Close */}
        <div className="flex items-center justify-between px-5 pt-5 pb-5">
          <BrandHeader />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF]">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                          isActive
                            ? 'bg-[#0F3D2E] font-semibold text-white shadow-xs'
                            : 'font-medium text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#34D399]' : 'text-[#6B7280]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: Admin Profile + Sign Out */}
        <div className="border-t border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F9FAFB] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F3D2E] text-xs font-bold text-white">
                {adminInitials}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-semibold text-[#111827]">
                  {adminName} · Admin
                </div>
                <div className="text-[11px] text-[#6B7280]">Full access</div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-[#6B7280] transition hover:bg-white hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/25"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
