import { useEffect } from 'react';
import { Code2, ExternalLink, X } from 'lucide-react';

interface LegalModalProps {
  mode: 'privacy' | 'howto' | 'code';
  githubRepoUrl?: string;
  onClose: () => void;
}

export function LegalModal({ mode, githubRepoUrl, onClose }: LegalModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-xs">
      <div className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-orange-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="sticky top-0 float-right cursor-pointer rounded-full border border-orange-200 bg-[#FFFBF5] p-1.5 text-stone-700 hover:bg-orange-100"
        >
          <X className="h-4 w-4" />
        </button>

        {mode === 'privacy' ? (
          <div className="space-y-3 text-xs leading-relaxed text-stone-600">
            <h3 className="font-display text-2xl font-bold text-stone-900">
              Aviso de Privacidad · QuincenaYa
            </h3>
            <p>
              Conforme a la Ley Federal de Protección de Datos Personales en Posesión de los
              Particulares (LFPDPPP), <strong>QuincenaYa</strong> informa que el nombre del cliente,
              notas de consumo y celular a 10 dígitos se emplean únicamente para llevar la cuenta de
              fiado/abonos y enviar solicitudes de cobro CoDi®.
            </p>
            <p>
              Los pagos caen directo a la cuenta del comercio mediante el API de <strong>pey</strong>{' '}
              y la red <strong>CoDi®</strong> de Banco de México. QuincenaYa no almacena contraseñas
              bancarias ni números de tarjeta.
            </p>
            <p>
              Los negocios, clientes y consumos precargados son ficticios para demostración en el
              Hackatón México 2026.
            </p>
            <p>
              <strong>Sin custodia de fondos:</strong> los cobros se liquidan directamente de cuenta a cuenta vía <strong>Banxico CoDi® / SPEI</strong> mediante la API de <strong>pey</strong> ($0.00 comisión bancaria), conforme a los lineamientos de interoperabilidad CoDi® y cumplimiento LFPDPPP.
            </p>
            <p>
              <strong>Analítica anónima de usabilidad:</strong> utilizamos Microsoft Clarity con enmascaramiento estricto de campos únicamente para analizar navegación y mejorar la experiencia de la demostración; nunca se capturan números telefónicos, RFC, CLABE ni datos bancarios.
            </p>
          </div>
        ) : mode === 'code' ? (
          <div className="space-y-4 text-xs leading-relaxed text-stone-600">
            <div className="flex items-center gap-2 text-orange-700">
              <Code2 className="h-4 w-4" />
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Arquitectura técnica · QuincenaYa
              </span>
            </div>
            <h3 className="font-display text-2xl font-bold text-stone-900">
              Cómo está construido QuincenaYa
            </h3>
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">1. Libreta y saldo por abonos</p>
                <p className="mt-1">
                  Registra cargos y abonos parciales (50% o saldo total) en SQLite con historial
                  detallado por cliente.
                </p>
              </div>
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">2. Cobro CoDi® Push y QR con pey</p>
                <p className="mt-1">
                  Dispara solicitudes individuales o masivas en quincena con{' '}
                  <code className="font-mono">/codi/pn</code> y{' '}
                  <code className="font-mono">/codi/qr</code> a $0 de comisión.
                </p>
              </div>
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">3. Webhooks + Idempotencia atómica</p>
                <p className="mt-1">
                  Descuenta el abono una sola vez verificando firmas HMAC de Standard Webhooks y
                  notifica vía SSE en tiempo real.
                </p>
              </div>
            </div>
            {githubRepoUrl ? (
              <a
                href={githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C2410C] py-3 text-xs font-bold text-white hover:bg-[#9A3412]"
              >
                Abrir repositorio en GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="rounded-xl border border-dashed border-orange-300 bg-[#FFFBF5] px-3 py-2 text-[11px] text-stone-500">
                Stack: React 19 + Vite + Tailwind + Express + SQLite (Node 24).
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-xs leading-relaxed text-stone-600">
            <h3 className="font-display text-2xl font-bold text-stone-900">
              ¿Cómo funciona QuincenaYa?
            </h3>
            <div className="space-y-3">
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">1. Anotas los consumos en la libreta</p>
                <p className="mt-1">
                  Carnicerías, papelerías y estéticas de barrio registran en segundos lo que sus
                  clientes frecuentes llevan anotado hasta quincena.
                </p>
              </div>
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">2. En quincena cobras con 1 clic (CoDi)</p>
                <p className="mt-1">
                  El cliente recibe un Push CoDi o escanea el QR para abonar la mitad o liquidar su
                  saldo completo sin mandar capturas ni ir al cajero.
                </p>
              </div>
              <div className="rounded-2xl border border-orange-200 bg-[#FFFBF5] p-3.5">
                <p className="font-bold text-stone-900">3. Saldo actualizado solo y recibo QR</p>
                <p className="mt-1">
                  El webhook verificado descuenta el abono al instante y entrega su comprobante de
                  saldo en cero.
                </p>
              </div>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end border-t border-black/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
