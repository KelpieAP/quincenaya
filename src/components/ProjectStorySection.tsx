import { BookOpen, CalendarHeart, CheckCircle2, Code2, HandCoins, MessageSquareOff, Rocket, Wallet } from 'lucide-react';

interface ProjectStorySectionProps {
  githubRepoUrl?: string;
  onOpenCodeModal: () => void;
}

export function ProjectStorySection({ githubRepoUrl, onOpenCodeModal }: ProjectStorySectionProps) {
  return (
    <section className="space-y-6 pt-4">
      <details className="group rounded-3xl border border-black/10 bg-white/85 px-6 py-4 shadow-2xs">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-neutral-600 select-none">
          <span>Historia, arquitectura y próximos pasos del proyecto</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-bold text-neutral-700 group-open:hidden">Ver detalles</span>
          <span className="hidden rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-bold text-neutral-700 group-open:inline">Ocultar</span>
        </summary>
        <div className="mt-6 space-y-10">
      <div className="rounded-3xl border border-orange-200/80 bg-white p-6 shadow-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
          ¿Por qué nace QuincenaYa?
        </span>
        <h2 className="mt-3 font-display text-2xl font-bold text-stone-900 sm:text-3xl">
          Digitalizar la confianza del barrio para que cobrar en quincena no dé pena ni trabajo.
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-stone-600">
          En miles de tienditas y comercios de barrio en México el fiado de confianza sostiene las ventas semanales,
          pero llevarlo en cuaderno de papel provoca olvidos, discusiones y cobranza incómoda por
          WhatsApp. Con <strong>QuincenaYa + CoDi® vía pey</strong>, cobrar un saldo o abono toma
          un clic y llega directo al banco a $0 comisión.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
            <BookOpen className="h-5 w-5 text-[#C2410C]" />
            <h3 className="mt-2.5 text-sm font-bold text-stone-900">Cuadernos perdidos</h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Las libretas de papel no calculan abonos parciales ni recuerdan automáticamente quién
              paga el viernes o el día 15.
            </p>
          </div>
          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
            <MessageSquareOff className="h-5 w-5 text-[#C2410C]" />
            <h3 className="mt-2.5 text-sm font-bold text-stone-900">Cobrar da pena</h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Mandar mensajes cobrando uno por uno quita tiempo y desgasta la relación con clientes
              de años.
            </p>
          </div>
          <div className="rounded-2xl border border-green-200 bg-green-50/60 p-4">
            <CheckCircle2 className="h-5 w-5 text-green-700" />
            <h3 className="mt-2.5 text-sm font-bold text-stone-900">Push en quincena a $0</h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              El cliente recibe el cobro oficial CoDi® en su app bancaria y liquida o abona el 50%
              en segundos sin comisiones.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-orange-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
              <Rocket className="h-3.5 w-3.5" />
              Próximas actualizaciones
            </span>
            <h3 className="mt-1 font-display text-xl font-bold text-stone-900">
              Más herramientas para comercios de colonia
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3.5 py-1.5 text-xs font-bold text-green-800">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              Hoy en vivo: Libreta + Abonos parciales/totales CoDi® reales
            </span>
            {githubRepoUrl ? (
              <a
                href={githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#9A3412]"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenCodeModal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#C2410C] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#9A3412]"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
              <CalendarHeart className="h-4 w-4 text-[#C2410C]" />
              Recordatorios 15 y último
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
              Disparo automático los días de quincena con resumen de consumos anotados.
            </p>
          </div>
          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
              <Wallet className="h-4 w-4 text-[#C2410C]" />
              Límite de crédito inteligente
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
              Topes configurables por cliente y alertas cuando un saldo lleva más de dos quincenas.
            </p>
          </div>
          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
              <HandCoins className="h-4 w-4 text-[#C2410C]" />
              Monedero de cliente frecuente
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
              Bonificación en saldo a favor cuando el cliente liquida puntual vía CoDi®.
            </p>
          </div>
        </div>
      </div>
        </div>
      </details>
    </section>
  );
}
