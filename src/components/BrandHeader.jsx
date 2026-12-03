export function BrandHeader() {
  return (
    <div className="flex items-center gap-3">
      <div
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F3D2E] text-white shadow-sm"
        aria-hidden="true"
      >
        <span className="font-display text-lg font-bold tracking-tight">L</span>
        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#34D399]" />
      </div>
      <div className="leading-tight">
        <div className="font-display text-lg font-bold tracking-tight text-[#111827]">
          LedgerFlow
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
          Accounting ERP
        </div>
      </div>
    </div>
  );
}
