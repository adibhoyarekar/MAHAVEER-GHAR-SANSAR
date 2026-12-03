import {
  BookOpen,
  FilePlus2,
  LayoutDashboard,
  Menu,
  Users,
} from 'lucide-react';

const MOBILE_TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'party-ledgers', label: 'Parties', icon: Users },
  { id: 'quick-entry', label: 'Entry', icon: FilePlus2 },
  { id: 'day-book', label: 'Day Book', icon: BookOpen },
];

/**
 * Sticky bottom navigation bar shown only on mobile/tablet (< lg) for
 * native PWA thumb navigation.
 */
export function MobileBottomNav({ activeNav, onSelectNav, onOpenMore }) {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white/95 backdrop-blur-md lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeNav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectNav(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition ${
                isActive ? 'text-[#0F3D2E]' : 'text-[#6B7280]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                  isActive ? 'bg-[#0F3D2E]/10 text-[#0F3D2E]' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className={isActive ? 'font-semibold' : ''}>
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMore}
          className="flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-[#6B7280] transition hover:text-[#111827]"
        >
          <span className="flex h-7 w-11 items-center justify-center rounded-full">
            <Menu className="h-4 w-4" />
          </span>
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}
