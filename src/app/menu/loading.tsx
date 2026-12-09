export default function MenuLoading() {
  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Sticky Header Skeleton */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-200" />
            <div className="space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded-md bg-slate-200" />
              <div className="h-3 w-52 animate-pulse rounded-md bg-slate-100" />
            </div>
          </div>
          <div className="h-8 w-16 animate-pulse rounded-xl bg-slate-200" />
        </div>

        {/* Order Type Selector + Category Pills Skeleton */}
        <div className="mx-auto max-w-4xl space-y-2.5 px-4 pb-3">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
            <div className="h-9 animate-pulse rounded-xl bg-white shadow-sm" />
            <div className="h-9 animate-pulse rounded-xl bg-slate-200/60" />
          </div>

          <div className="flex gap-2 overflow-hidden pb-0.5">
            {["w-24", "w-24", "w-28", "w-24"].map((w, idx) => (
              <div
                key={idx}
                className={`h-7 shrink-0 animate-pulse rounded-full ${
                  idx === 0 ? "bg-slate-300" : "bg-slate-200/80"
                } ${w}`}
              />
            ))}
          </div>
        </div>
      </header>

      {/* Menu Sections Skeleton */}
      <main className="mx-auto max-w-4xl space-y-8 px-4 pt-6">
        {[0, 1].map((sectionIdx) => (
          <section key={sectionIdx}>
            <div className="mb-3 space-y-1.5">
              <div className="h-5 w-32 animate-pulse rounded-md bg-slate-200" />
              <div className="h-3 w-48 animate-pulse rounded-md bg-slate-100" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((cardIdx) => (
                <div
                  key={cardIdx}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="h-4 w-3/4 animate-pulse rounded-md bg-slate-200" />
                    <div className="h-3 w-full animate-pulse rounded-md bg-slate-100" />
                    <div className="h-3 w-2/3 animate-pulse rounded-md bg-slate-100" />
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <div className="space-y-1.5">
                      <div className="h-4 w-20 animate-pulse rounded-md bg-slate-200" />
                      <div className="h-3 w-12 animate-pulse rounded-md bg-slate-100" />
                    </div>
                    <div className="h-8 w-24 animate-pulse rounded-xl bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
