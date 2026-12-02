export const headerBtn =
  "flex items-center gap-2 rounded-xl bg-gold px-5 py-2.5 font-semibold text-bark shadow-md transition hover:-translate-y-0.5 hover:brightness-105 disabled:translate-y-0 disabled:opacity-50";

export default function PageHeader({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ironside to-[#463f33] p-6 text-cream shadow-lg sm:p-7">
      <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-white/5" />
      <div className="pointer-events-none absolute -bottom-20 right-32 h-44 w-44 rounded-full bg-gold/15" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {Icon && (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gold text-bark shadow-md">
              <Icon size={24} />
            </span>
          )}
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-cream/80">{subtitle}</p>}
          </div>
        </div>
        {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
      </div>
    </section>
  );
}