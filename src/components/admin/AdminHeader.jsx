import { useState } from 'react';
import { Bell, Download, Menu, Search, X } from 'lucide-react';

/**
 * Returns a polite time-of-day greeting based on local hour.
 */
function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Responsive top header for the Admin app.
 * Compact single-row bar on mobile with expandable search; full toolbar on desktop.
 */
export function AdminHeader({
  activeLabel,
  subtitleOverride,
  isDashboard,
  adminName,
  adminInitials,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  installPrompt,
  onInstallClick,
}) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const greeting = getTimeGreeting();

  const titleText = isDashboard ? `${greeting}, ${adminName}` : activeLabel;
  const subtitleText = isDashboard
    ? "Here's your organization's financial position and today's activity."
    : subtitleOverride ||
      `Manage ${activeLabel.toLowerCase()} records and settings.`;

  return (
    <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <div className="px-4 py-3 sm:px-6 lg:px-8 lg:py-4">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Hamburger (mobile) + Title */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] transition hover:bg-[#F9FAFB] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="min-w-0">
              <h1 className="font-display truncate text-base font-bold tracking-tight text-[#111827] sm:text-xl lg:text-2xl">
                {titleText}
              </h1>
              <p className="hidden truncate text-xs text-[#6B7280] sm:mt-0.5 sm:block sm:text-sm">
                {subtitleText}
              </p>
            </div>
          </div>

          {/* Right: Desktop Search + Mobile Search Toggle + Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop Search */}
            <div className="relative hidden md:block md:w-56 lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search anything..."
                aria-label="Search"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2 pl-9 pr-3 text-xs text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#0F3D2E]/10"
              />
            </div>

            {/* Mobile Search Icon Button */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition md:hidden ${
                mobileSearchOpen || searchQuery
                  ? 'border-[#0F3D2E]/30 bg-[#0F3D2E]/5 text-[#0F3D2E]'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
              }`}
            >
              {mobileSearchOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </button>

            {installPrompt && (
              <button
                type="button"
                onClick={onInstallClick}
                aria-label="Install app"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#F9FAFB] sm:px-3"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827]"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </button>

            <div
              title={`${adminName} · Admin`}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F3D2E] text-xs font-bold text-white"
            >
              {adminInitials}
            </div>
          </div>
        </div>

        {/* Mobile Subtitle (clean 1-2 line wrap under title bar) */}
        <p className="mt-1.5 text-xs leading-snug text-[#6B7280] sm:hidden">
          {subtitleText}
        </p>

        {/* Expandable Mobile Search Bar */}
        {mobileSearchOpen && (
          <div className="mt-3 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search anything..."
                aria-label="Search"
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-2.5 pl-9 pr-8 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#0F3D2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
