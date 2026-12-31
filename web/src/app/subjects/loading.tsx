export default function SubjectsLoading() {
  return (
    <div className="bg-uf-canvas" aria-busy="true" aria-live="polite">
      <span className="sr-only">جارٍ تحميل المواد الدراسية…</span>

      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pb-12 sm:pt-10">
          <div className="h-4 w-36 rounded-full bg-white/10" />
          <div className="mt-7 h-11 w-72 max-w-full rounded-2xl bg-white/10" />
          <div className="mt-4 h-5 w-[min(560px,100%)] rounded-xl bg-white/10" />
          <div className="mt-5 h-5 w-[min(420px,85%)] rounded-xl bg-white/10" />
          <div className="mt-7 grid max-w-lg grid-cols-3 gap-2.5 sm:gap-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-[72px] rounded-2xl border border-white/10 bg-white/[0.06]"
              />
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-3">
          <div className="uf-skeleton h-4 w-28 rounded-full" />
          <div className="uf-skeleton h-8 w-64 max-w-full rounded-xl" />
          <div className="uf-skeleton h-4 w-[min(520px,100%)] rounded-full" />
        </div>

        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-4 shadow-uf-md sm:p-5">
          <div className="uf-skeleton h-12 w-full rounded-xl sm:h-[46px]" />
          <div className="mt-4 flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="uf-skeleton h-10 w-28 rounded-full" />
            ))}
          </div>
          <div className="uf-skeleton mt-4 h-4 w-40 rounded-full" />
        </div>

        <div className="mt-9">
          <div className="mb-4 flex items-center gap-3">
            <div className="uf-skeleton h-11 w-11 rounded-[14px]" />
            <div className="space-y-2">
              <div className="uf-skeleton h-5 w-36 rounded-full" />
              <div className="uf-skeleton h-3 w-52 max-w-full rounded-full" />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, index) => (
              <div
                key={index}
                className="uf-skeleton min-h-[178px] rounded-uf-xl sm:min-h-[198px]"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
