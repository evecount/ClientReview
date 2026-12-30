export function SiteHeader() {
  return (
    <header className="border-b border-[#d5d9ea] bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">
            C
          </div>
          <div>
            <p className="font-headline text-lg font-bold tracking-tight text-primary">ClientReview</p>
            <p className="text-xs text-[#5b6785]">Sell-once action reports</p>
          </div>
        </div>
        <p className="rounded-full bg-[#e8f5fd] px-3 py-1 text-xs font-semibold text-primary">US$7 one-time</p>
      </div>
    </header>
  );
}
