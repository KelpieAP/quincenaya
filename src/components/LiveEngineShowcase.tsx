import { useState } from 'react';
import { Activity, ArrowRight, ShieldCheck, Sparkles, Zap } from 'lucide-react';

export function LiveEngineShowcase() {
  const [volume, setVolume] = useState<number>(25);
  const [ticket, setTicket] = useState<number>(480);

  const monthlyGross = volume * ticket * 2;
  const monthlySavings = Math.round(monthlyGross * 0.0406);
  const annualSavings = monthlySavings * 12;

  return (
    <section id="motor-codi" className="mt-10">
      <div className="overflow-hidden rounded-2xl border-2 border-[#D9C48C] bg-[#FEF6DC] p-6 text-[#292018] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5D4A8] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-green-300 bg-white px-3 py-1 text-[11px] font-bold text-[#15803D]">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              Red CoDi® Banxico / SPEI 24/7
            </span>
            <span className="rounded-full border border-[#D9C48C] bg-white/70 px-3 py-1 text-[11px] font-semibold text-[#786552]">
              Tienditas &amp; Negocios de Barrio
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#57483A]">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-[#EA580C]" /> Sin rentar terminal
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" /> HMAC-SHA256
            </span>
          </div>
        </div>

        <div className="mt-6">
          <p className="mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
            <Activity className="h-3.5 w-3.5" />
            Motor CoDi® Tienditas
          </p>
          <div className="grid items-center gap-3 md:grid-cols-7">
            <div className="rounded-xl border border-[#D9C48C] bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase text-[#EA580C]">1. Libreta</div>
              <div className="mt-1 text-xs font-bold">Saldo fiado</div>
              <div className="mt-0.5 text-[11px] text-[#786552]">Total o abono 50%</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" /></div>
            </div>
            <div className="rounded-xl border border-[#D9C48C] bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase text-[#EA580C]">2. API pey</div>
              <div className="mt-1 text-xs font-bold">Liga QR / Push</div>
              <div className="mt-0.5 text-[11px] text-[#786552]">Por WhatsApp</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" style={{ animationDelay: '0.7s' }} /></div>
            </div>
            <div className="rounded-xl border border-[#D9C48C] bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase text-[#EA580C]">3. Banxico</div>
              <div className="mt-1 text-xs font-bold">SPEI $0.00</div>
              <div className="mt-0.5 text-[11px] text-[#786552]">Directo a cuenta</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" style={{ animationDelay: '1.4s' }} /></div>
            </div>
            <div className="rounded-xl border-2 border-[#15803D] bg-green-50 p-3.5">
              <div className="text-[10px] font-bold uppercase text-[#15803D]">4. Saldo</div>
              <div className="mt-1 text-xs font-bold">Actualizado ✓</div>
              <div className="mt-0.5 text-[11px] text-green-800">Recibo automático</div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-5 rounded-xl border border-[#D9C48C] bg-white p-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
              <Sparkles className="h-3.5 w-3.5 text-[#EA580C]" />
              Simulador de ahorro vs terminal portátil (4.06% IVA incl.)
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs text-[#57483A]">
                <span className="flex justify-between">
                  <span>Clientes en libreta</span>
                  <strong className="text-[#292018]">{volume}</strong>
                </span>
                <input
                  type="range"
                  min={5}
                  max={80}
                  step={5}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="mt-2 w-full cursor-pointer accent-[#EA580C]"
                />
              </label>
              <label className="block text-xs text-[#57483A]">
                <span className="flex justify-between">
                  <span>Saldo quincenal</span>
                  <strong className="text-[#292018]">${ticket.toLocaleString('es-MX')}</strong>
                </span>
                <input
                  type="range"
                  min={150}
                  max={1500}
                  step={50}
                  value={ticket}
                  onChange={(e) => setTicket(Number(e.target.value))}
                  className="mt-2 w-full cursor-pointer accent-[#EA580C]"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#D9C48C] bg-[#FFFBF0] p-4 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[#57483A]">Ahorro mensual</span>
              <span className="text-2xl font-extrabold text-[#15803D]">
                ${monthlySavings.toLocaleString('es-MX')} MXN
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="text-[#57483A]">Ahorro anual proyectado</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#292018]">
                <ArrowRight className="h-3 w-3 text-[#EA580C]" />
                ${annualSavings.toLocaleString('es-MX')} MXN/año
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-[10px] text-[#57483A]">
              <div className="flex items-center gap-2">
                <span className="w-20">CoDi® pey</span>
                <div className="h-2 flex-1 rounded-full bg-green-100">
                  <div className="h-2 w-2 rounded-full bg-[#15803D]" />
                </div>
                <span className="font-bold text-[#15803D]">$0.00</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-20">Terminal 4.06%</span>
                <div className="h-2 flex-1 rounded-full bg-rose-100">
                  <div className="h-2 w-full rounded-full bg-rose-500/80" />
                </div>
                <span className="font-bold text-rose-600">-${monthlySavings.toLocaleString('es-MX')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
