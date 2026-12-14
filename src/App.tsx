import { useEffect, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Code2,
  ExternalLink,
  HelpCircle,
  Loader2,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  PeyMethod,
  ShopLedgerDashboard,
  SystemConfigStatus,
  TabCustomer,
} from '../shared/types';
import { LegalModal } from './components/LegalModals';
import { ProjectStorySection } from './components/ProjectStorySection';
import { LiveEngineShowcase } from './components/LiveEngineShowcase';

interface ShopSummary {
  id: string;
  name: string;
  category: string;
  city: string;
  paydayLabel: string;
}

export default function App() {
  const [config, setConfig] = useState<SystemConfigStatus | null>(null);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [activeShopId, setActiveShopId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('negocio') || 'carniceria-pepe';
  });
  const [standaloneCustomerId, setStandaloneCustomerId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('vista') === 'cliente' ? params.get('cliente') : null;
  });

  const [shop, setShop] = useState<ShopLedgerDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoPesoMode, setIsDemoPesoMode] = useState(true);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentType, setPaymentType] = useState<'full' | 'half'>('full');
  const [peyMethod, setPeyMethod] = useState<PeyMethod>('qr');
  const [phoneInput, setPhoneInput] = useState('');
  const [charging, setCharging] = useState(false);
  const [batchCharging, setBatchCharging] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);
  const [testingIdemp, setTestingIdemp] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Add fiado entry inline
  const [newDesc, setNewDesc] = useState('');
  const [newAmt, setNewAmt] = useState('');
  const [addingEntry, setAddingEntry] = useState(false);

  // Add customer modal
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custDue, setCustDue] = useState('Quincena 15');
  const [custNote, setCustNote] = useState('');
  const [custAmt, setCustAmt] = useState('250');
  const [addingCust, setAddingCust] = useState(false);

  const [legalModal, setLegalModal] = useState<'privacy' | 'howto' | 'code' | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4200);
  };

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((c: SystemConfigStatus) => setConfig(c))
      .catch(() => null);

    fetch('/api/shops')
      .then((r) => r.json())
      .then((d: { shops: ShopSummary[] }) => setShops(d.shops))
      .catch(() => null);
  }, []);

  useEffect(() => {
    setLoading(true);
    setPushError(null);

    fetch(`/api/shops/${activeShopId}`)
      .then((r) => r.json())
      .then((d: { shop?: ShopLedgerDashboard }) => {
        if (d.shop) {
          setShop(d.shop);
          const firstOwing = d.shop.customers.find((c) => c.balanceMxn > 0);
          setSelectedCustomerId(firstOwing?.id || d.shop.customers[0]?.id || '');
        }
      })
      .finally(() => setLoading(false));

    const es = new EventSource(`/api/shops/${activeShopId}/stream`);
    es.addEventListener('shop_updated', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as { shop: ShopLedgerDashboard };
      setShop(data.shop);
    });
    es.addEventListener('customer_paid', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as {
        customer: TabCustomer;
        shop: ShopLedgerDashboard;
      };
      setShop(data.shop);
      showToast(
        'ok',
        `Abono CoDi conciliado: ${data.customer.fullName} · Saldo $${data.customer.balanceMxn.toFixed(2)}`
      );
    });
    es.addEventListener('idempotency_blocked', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as { shop: ShopLedgerDashboard };
      setShop(data.shop);
      showToast('ok', 'Webhook duplicado bloqueado por idempotencia.');
    });

    return () => es.close();
  }, [activeShopId]);

  const activeCustomer =
    shop && standaloneCustomerId
      ? shop.customers.find((c) => c.id === standaloneCustomerId) || shop.customers[0] || null
      : shop?.customers.find((c) => c.id === selectedCustomerId) || shop?.customers[0] || null;

  useEffect(() => {
    if (activeCustomer) {
      setPhoneInput(activeCustomer.phoneNumber);
      setPushError(null);
    }
  }, [activeCustomer?.id]);

  // Production status poll fallback
  useEffect(() => {
    if (
      !activeCustomer ||
      activeCustomer.status !== 'requested' ||
      config?.peyMode !== 'production'
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/customers/${activeCustomer.id}/check-status`, {
          method: 'POST',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { paid?: boolean; shop?: ShopLedgerDashboard };
        if (data.paid && data.shop) setShop(data.shop);
      } catch {
        // ignore transient poll errors
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [activeCustomer?.id, activeCustomer?.status, config?.peyMode]);

  const selectShop = (id: string) => {
    setActiveShopId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('negocio', id);
    window.history.replaceState({}, '', url.toString());
  };

  const handleChargeCustomer = async (overrideMethod?: PeyMethod, targetCustomer?: TabCustomer) => {
    const cust = targetCustomer || activeCustomer;
    if (!cust || cust.balanceMxn <= 0) return;
    const chosen = overrideMethod || peyMethod;
    const targetPhone = targetCustomer ? targetCustomer.phoneNumber : phoneInput;

    if (chosen === 'pn' && targetPhone.replace(/\D/g, '').length < 10) {
      showToast('err', 'Ingresa celular a 10 dígitos para enviar el Push CoDi.');
      return;
    }

    setCharging(true);
    setPushError(null);
    try {
      const res = await fetch(`/api/customers/${cust.id}/charge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          peyMethod: chosen,
          phoneNumber: targetPhone,
          paymentType: targetCustomer ? 'full' : paymentType,
          isDemoPesoMode,
        }),
      });
      const data = (await res.json()) as { shop?: ShopLedgerDashboard; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error generando cobro CoDi');
      if (data.shop) setShop(data.shop);
      setSelectedCustomerId(cust.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error enviando cobro CoDi';
      if (chosen === 'pn') setPushError(msg);
      else showToast('err', msg);
    } finally {
      setCharging(false);
    }
  };

  const handleBatchCharge = async () => {
    if (!shop) return;
    setBatchCharging(true);
    try {
      const res = await fetch(`/api/shops/${shop.id}/charge-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDemoPesoMode }),
      });
      const data = (await res.json()) as {
        sentCount: number;
        errors: string[];
        shop: ShopLedgerDashboard;
      };
      if (data.shop) setShop(data.shop);
      if (data.errors?.length && data.sentCount === 0) {
        showToast(
          'err',
          'Los teléfonos precargados son ficticios. Usa "+ Nuevo cliente" con tu número o genera un QR.'
        );
      } else {
        showToast('ok', `Cobros de quincena enviados: ${data.sentCount}`);
      }
    } finally {
      setBatchCharging(false);
    }
  };

  const handleDemoConfirm = async () => {
    if (!activeCustomer) return;
    setConfirmingDemo(true);
    try {
      const res = await fetch(`/api/customers/${activeCustomer.id}/demo-confirm`, {
        method: 'POST',
      });
      const data = (await res.json()) as { shop?: ShopLedgerDashboard; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error confirmando abono');
      if (data.shop) setShop(data.shop);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error confirmando abono');
    } finally {
      setConfirmingDemo(false);
    }
  };

  const handleAddEntry = async () => {
    if (!activeCustomer || !newDesc.trim() || Number(newAmt) <= 0) return;
    setAddingEntry(true);
    try {
      const res = await fetch(`/api/customers/${activeCustomer.id}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: newDesc.trim(), amountMxn: Number(newAmt) }),
      });
      const data = (await res.json()) as { shop?: ShopLedgerDashboard; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error anotando fiado');
      if (data.shop) setShop(data.shop);
      setNewDesc('');
      setNewAmt('');
      showToast('ok', 'Nuevo consumo anotado en la libreta.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error anotando fiado');
    } finally {
      setAddingEntry(false);
    }
  };

  const handleAddCustomer = async () => {
    if (!shop || !custName.trim() || custPhone.replace(/\D/g, '').length < 10) return;
    setAddingCust(true);
    try {
      const res = await fetch(`/api/shops/${shop.id}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: custName.trim(),
          phoneNumber: custPhone,
          dueLabel: custDue,
          initialNote: custNote.trim() || 'Consumo anotado en libreta',
          initialAmountMxn: Number(custAmt) || 250,
        }),
      });
      const data = (await res.json()) as {
        customer?: TabCustomer;
        shop?: ShopLedgerDashboard;
        error?: string;
      };
      if (!res.ok || !data.customer) throw new Error(data.error || 'Error agregando cliente');
      if (data.shop) setShop(data.shop);
      setSelectedCustomerId(data.customer.id);
      setShowAddCustomer(false);
      setCustName('');
      setCustPhone('');
      setCustNote('');
      showToast('ok', `${data.customer.fullName} anotado en la libreta.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error agregando cliente');
    } finally {
      setAddingCust(false);
    }
  };

  const handleTestIdempotency = async () => {
    if (!activeCustomer) return;
    setTestingIdemp(true);
    try {
      await fetch(`/api/customers/${activeCustomer.id}/test-idempotency`, { method: 'POST' });
    } finally {
      setTestingIdemp(false);
    }
  };

  const handleReset = async () => {
    if (!shop) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/shops/${shop.id}/reset`, { method: 'POST' });
      const data = (await res.json()) as { shop?: ShopLedgerDashboard };
      if (data.shop) {
        setShop(data.shop);
        const firstOwing = data.shop.customers.find((c) => c.balanceMxn > 0);
        setSelectedCustomerId(firstOwing?.id || data.shop.customers[0]?.id || '');
        showToast('ok', 'Libreta reiniciada.');
      }
    } finally {
      setResetting(false);
    }
  };

  // --- STANDALONE CUSTOMER VIEW (?vista=cliente) ---
  if (standaloneCustomerId && shop && activeCustomer) {
    const isSettled = activeCustomer.balanceMxn <= 0;
    const creditMxn =
      paymentType === 'half'
        ? Math.max(1, Math.round((activeCustomer.balanceMxn / 2) * 100) / 100)
        : activeCustomer.balanceMxn;
    const chargeDisplay = isDemoPesoMode ? 0.01 : creditMxn;

    return (
      <div className="min-h-screen bg-[#FFFBF5] px-4 py-6 text-[#1C1917]">
        {toast && (
          <div className="fixed top-4 right-4 z-50 rounded-2xl border border-orange-200 bg-white px-4 py-3 text-xs font-semibold shadow-lg">
            {toast.text}
          </div>
        )}
        <div className="mx-auto max-w-md space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C2410C] text-white">
                <BookMarked className="h-4 w-4" />
              </div>
              <span className="font-display text-lg font-bold">QuincenaYa</span>
            </div>
            <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-bold text-[#C2410C]">
              {isDemoPesoMode ? 'Demo $0.01 MXN' : shop.name}
            </span>
          </div>

          <div className="overflow-hidden rounded-3xl border border-orange-200 bg-white p-6 shadow-xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
              {shop.name} · {activeCustomer.dueLabel}
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-bold text-stone-900">
              {activeCustomer.fullName}
            </h1>

            <div className="mt-4 rounded-2xl border border-orange-100 bg-[#FFFBF5] p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-stone-600">Saldo pendiente en libreta</span>
                <span
                  className={`font-display text-3xl font-bold ${
                    isSettled ? 'text-green-700' : 'text-[#C2410C]'
                  }`}
                >
                  ${activeCustomer.balanceMxn.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 text-xs">
              <p className="font-bold text-stone-700">Movimientos:</p>
              {activeCustomer.entries.map((e) => (
                <div key={e.id} className="flex justify-between rounded-xl bg-stone-50 px-3 py-2">
                  <span className={e.kind === 'payment' ? 'font-semibold text-green-700' : 'text-stone-700'}>
                    {e.description}
                  </span>
                  <span className={`font-mono font-bold ${e.kind === 'payment' ? 'text-green-700' : 'text-stone-900'}`}>
                    {e.kind === 'payment' ? `-$${e.amountMxn.toFixed(2)}` : `$${e.amountMxn.toFixed(2)}`}
                  </span>
                </div>
              ))}
            </div>

            {isSettled ? (
              <div className="mt-5 rounded-2xl bg-green-700 p-5 text-center text-white">
                <CheckCircle2 className="mx-auto h-8 w-8 text-green-200" />
                <p className="mt-2 font-display text-xl font-bold">¡Cuenta al corriente!</p>
                {activeCustomer.receiptQrDataUrl && (
                  <img
                    src={activeCustomer.receiptQrDataUrl}
                    alt="Comprobante QR"
                    className="mx-auto mt-3 h-32 w-32 rounded-xl bg-white p-1.5"
                  />
                )}
              </div>
            ) : activeCustomer.status === 'requested' ? (
              <div className="mt-5 space-y-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-center">
                {activeCustomer.lastMethod === 'qr' && activeCustomer.peyQrDataUrl ? (
                  <img
                    src={activeCustomer.peyQrDataUrl}
                    alt="QR CoDi"
                    className="mx-auto h-44 w-44 rounded-xl border border-orange-200 bg-white p-1.5"
                  />
                ) : (
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C2410C]" />
                )}
                <button
                  type="button"
                  disabled={confirmingDemo}
                  onClick={() => void handleDemoConfirm()}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-green-700 bg-green-50 py-3 text-xs font-bold text-green-900"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Simular abono (vista rápida)
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentType('full')}
                    className={`cursor-pointer rounded-xl border py-2 text-xs font-bold ${
                      paymentType === 'full'
                        ? 'border-[#C2410C] bg-orange-50 text-[#C2410C]'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    Liquidar (${activeCustomer.balanceMxn.toFixed(0)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentType('half')}
                    className={`cursor-pointer rounded-xl border py-2 text-xs font-bold ${
                      paymentType === 'half'
                        ? 'border-[#C2410C] bg-orange-50 text-[#C2410C]'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    Abonar 50%
                  </button>
                </div>

                <button
                  type="button"
                  disabled={charging}
                  onClick={() => void handleChargeCustomer('qr')}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#C2410C] py-3.5 text-sm font-bold text-white hover:bg-[#9A3412]"
                >
                  <QrCode className="h-4 w-4" />
                  Pagar ${chargeDisplay.toFixed(2)} con QR CoDi
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 text-center text-[11px] text-stone-500">
            <button
              type="button"
              onClick={() => {
                setStandaloneCustomerId(null);
                const url = new URL(window.location.href);
                url.searchParams.delete('vista');
                url.searchParams.delete('cliente');
                window.history.replaceState({}, '', url.toString());
              }}
              className="cursor-pointer font-semibold text-[#C2410C] underline"
            >
              ← Volver a la libreta completa
            </button>
            <p>
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong className="text-stone-800">Kelpie Alcalá</strong>.
            </p>
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="cursor-pointer underline"
            >
              Aviso de Privacidad
            </button>
          </div>
        </div>
        {legalModal && (
          <LegalModal
            mode={legalModal}
            githubRepoUrl={config?.githubRepoUrl}
            onClose={() => setLegalModal(null)}
          />
        )}
      </div>
    );
  }

  const activeCreditMxn = activeCustomer
    ? paymentType === 'half'
      ? Math.max(1, Math.round((activeCustomer.balanceMxn / 2) * 100) / 100)
      : activeCustomer.balanceMxn
    : 0;
  const activeChargeDisplay = isDemoPesoMode && activeCreditMxn > 0 ? 0.01 : activeCreditMxn;

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-[#1C1917]">
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm rounded-2xl border border-orange-200 bg-white px-4 py-3 text-xs font-semibold shadow-lg">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                toast.type === 'ok' ? 'bg-green-600' : 'bg-orange-600'
              }`}
            />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-orange-200/70 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C2410C] text-white">
                <BookMarked className="h-4 w-4" />
              </div>
              <span className="font-display text-2xl font-bold leading-none text-stone-900">
                QuincenaYa
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {shops.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectShop(s.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                    s.id === activeShopId
                      ? 'bg-[#C2410C] text-white'
                      : 'text-stone-600 hover:bg-orange-50'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDemoPesoMode((v) => !v)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                isDemoPesoMode
                  ? 'border-green-200 bg-green-50 text-green-800'
                  : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isDemoPesoMode ? 'bg-green-600' : 'bg-stone-400'
                }`}
              />
              Demo $0.01 MXN
            </button>

            {config && (
              <span className="hidden items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    config.peyMode === 'production' ? 'bg-green-600' : 'bg-amber-500'
                  }`}
                />
                {config.peyMode === 'production' ? 'Producción' : 'Prueba local'}
              </span>
            )}

            <button
              type="button"
              onClick={() => setLegalModal('howto')}
              className="flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-orange-50"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Cómo funciona</span>
            </button>

                        <a
              href="https://youtu.be/yDz8IQB0sEc"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
            >
              <span>▶</span>
              Video Demo
            </a>
            <a
              href="https://wa.me/?text=Hola,%20paga%20tu%20cobro%20CoDi%20($0%20comisi%C3%B3n)%20aqu%C3%AD:%20https://quincenaya.onrender.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              WhatsApp
            </a>
            {config?.githubRepoUrl ? (
              <a
                href={config.githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-[#C2410C] hover:bg-orange-200"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setLegalModal('code')}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-[#C2410C] hover:bg-orange-200"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Hero */}
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white px-3.5 py-1 text-[11px] font-bold tracking-wide text-[#C2410C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C2410C]" />
              Hackatón México 2026 · Proyecto participante
            </div>
            <h1 className="font-display text-4xl font-bold leading-tight text-stone-900 sm:text-5xl">
              Tu libreta de fiado, cobrada en quincena en 1 clic.
            </h1>
            <p className="mt-2.5 text-sm text-stone-600">
              Anota consumos, acepta abonos parciales o liquidaciones por CoDi® ($0 comisión) y
              olvídate de cobrar por WhatsApp.
            </p>
          </div>

          {shop && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddCustomer(true)}
                className="flex cursor-pointer items-center gap-1.5 rounded-2xl border border-orange-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-800 hover:border-[#C2410C]"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#C2410C]" />
                Nuevo cliente
              </button>
              <button
                type="button"
                disabled={shop.owingCount === 0 || batchCharging}
                onClick={() => void handleBatchCharge()}
                className="flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#C2410C] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#9A3412] disabled:opacity-40"
              >
                {batchCharging ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Cobrar quincena ({shop.owingCount})
              </button>
              <button
                type="button"
                onClick={() => void handleReset()}
                disabled={resetting}
                className="flex cursor-pointer items-center gap-1 rounded-2xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-semibold text-stone-600 hover:text-stone-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar
              </button>
            </div>
          )}
        </div>

        {/* KPI Bar */}
        {shop && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-orange-200/70 bg-white p-4">
              <p className="text-xs font-medium text-stone-500">Por cobrar en libreta</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#C2410C]">
                ${shop.totalReceivableMxn.toLocaleString('es-MX')}
              </p>
            </div>
            <div className="rounded-2xl border border-orange-200/70 bg-white p-4">
              <p className="text-xs font-medium text-stone-500">Cobrado en quincena</p>
              <p className="mt-1 font-display text-2xl font-bold text-green-700">
                ${shop.totalCollectedMxn.toLocaleString('es-MX')}
              </p>
            </div>
            <div className="rounded-2xl border border-orange-200/70 bg-white p-4">
              <p className="text-xs font-medium text-stone-500">Cuentas al día</p>
              <p className="mt-1 font-display text-2xl font-bold text-stone-900">
                {shop.settledCount} / {shop.customers.length}
              </p>
            </div>
            <div className="rounded-2xl border border-orange-200/70 bg-white p-4">
              <p className="text-xs font-medium text-stone-500">Ahorro en comisiones</p>
              <p className="mt-1 font-display text-2xl font-bold text-stone-900">
                ${shop.savedCommissionMxn.toFixed(2)}
              </p>
            </div>
          </div>
        )}
                  {/* Quick-start 3-step bar */}
        <div className=" flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-black/10 bg-white/90 px-4 py-2.5 text-xs font-medium text-neutral-700 shadow-2xs">
          <span className="font-bold text-neutral-900">Cómo probar en 3 pasos:</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1">1. Elige cliente de la libreta</span>
          <span className="text-neutral-400">→</span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">2. Cobra abono o saldo CoDi® ($0.01 Demo)</span>
          <span className="text-neutral-400">→</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1">3. Libreta actualizada al instante</span>
        </div>

        {loading || !shop ? (
          <div className="flex h-80 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#C2410C]" />
          </div>
        ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* LEFT 7 COLS: NEIGHBORHOOD LEDGER */}
            <section className="overflow-hidden rounded-3xl border border-orange-200/80 bg-white shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100 px-6 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    Libreta · {shop.name}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {shop.city} · Corte: {shop.paydayLabel}
                  </p>
                </div>
                <span className="text-xs text-stone-500">
                  Toca un cliente para abonar o liquidar
                </span>
              </div>

              <div className="divide-y divide-orange-100/70">
                {shop.customers.map((c) => {
                  const selected = activeCustomer?.id === c.id;
                  const settled = c.balanceMxn <= 0;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 px-6 py-4 transition ${
                        selected ? 'bg-orange-50/80' : 'hover:bg-[#FFFBF5]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-stone-900">{c.fullName}</span>
                          {settled ? (
                            <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[10px] font-bold text-green-800">
                              Saldo en $0 ✓
                            </span>
                          ) : c.status === 'requested' ? (
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                              Cobro enviado
                            </span>
                          ) : (
                            <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                              {c.dueLabel}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-stone-500">
                          Tel ***{c.phoneNumber.slice(-4)} · {c.entries.length} movimiento(s)
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-right">
                          <p className="text-[10px] text-stone-400">Debe</p>
                          <p
                            className={`font-display text-lg font-bold ${
                              settled ? 'text-green-700' : 'text-stone-900'
                            }`}
                          >
                            ${c.balanceMxn.toFixed(0)}
                          </p>
                        </div>

                        {!settled && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={charging}
                              onClick={() => void handleChargeCustomer('qr', c)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#C2410C] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#9A3412]"
                            >
                              <QrCode className="h-3 w-3" />
                              QR
                            </button>
                            <button
                              type="button"
                              disabled={charging}
                              onClick={() => void handleChargeCustomer('pn', c)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-800 hover:border-[#C2410C]"
                            >
                              Push
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* RIGHT 5 COLS: STICKY ACCOUNT TAB & CODI CHECKOUT */}
            <aside className="lg:sticky lg:top-6 lg:col-span-5">
              {activeCustomer ? (
                <div className="overflow-hidden rounded-3xl border border-orange-200 bg-white shadow-lg">
                  <div className="flex items-center justify-between border-b border-orange-100 bg-[#FFFBF5] px-6 py-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
                        Cuenta en libreta
                      </p>
                      <h3 className="font-display text-xl font-bold text-stone-900">
                        {activeCustomer.fullName}
                      </h3>
                    </div>
                    <a
                      href={`/?negocio=${encodeURIComponent(shop.id)}&cliente=${encodeURIComponent(activeCustomer.id)}&vista=cliente`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-white px-3 py-1 text-[11px] font-bold text-[#C2410C] hover:bg-orange-50"
                    >
                      Vista cliente
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="space-y-4 p-6">
                    {/* Entries history */}
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-xs">
                      {activeCustomer.entries.map((e) => (
                        <div
                          key={e.id}
                          className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2"
                        >
                          <span
                            className={
                              e.kind === 'payment' ? 'font-bold text-green-700' : 'text-stone-700'
                            }
                          >
                            {e.description}
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              e.kind === 'payment' ? 'text-green-700' : 'text-stone-900'
                            }`}
                          >
                            {e.kind === 'payment'
                              ? `-$${e.amountMxn.toFixed(2)}`
                              : `$${e.amountMxn.toFixed(2)}`}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Add new fiado entry */}
                    <div className="flex gap-2 border-t border-orange-100 pt-3">
                      <input
                        type="text"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="+ Anotar fiado (ej. 1 kg bistec)"
                        className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-[#C2410C] focus:outline-none"
                      />
                      <input
                        type="number"
                        value={newAmt}
                        onChange={(e) => setNewAmt(e.target.value)}
                        placeholder="$"
                        className="w-20 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 font-mono text-xs text-stone-900 focus:border-[#C2410C] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={addingEntry || !newDesc.trim() || Number(newAmt) <= 0}
                        onClick={() => void handleAddEntry()}
                        className="cursor-pointer rounded-xl bg-stone-900 px-3 py-2 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Settlement or Payment box */}
                    {activeCustomer.balanceMxn <= 0 ? (
                      <div className="space-y-3 rounded-2xl border border-green-200 bg-green-50 p-5 text-center">
                        <CheckCircle2 className="mx-auto h-8 w-8 text-green-700" />
                        <p className="font-display text-lg font-bold text-green-900">
                          ¡Saldo liquidado en $0.00!
                        </p>
                        {activeCustomer.receiptQrDataUrl && (
                          <img
                            src={activeCustomer.receiptQrDataUrl}
                            alt="Comprobante QR"
                            className="mx-auto h-28 w-28 rounded-xl border border-green-200 bg-white p-1"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => void handleTestIdempotency()}
                          disabled={testingIdemp}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-green-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-green-900"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {testingIdemp
                            ? 'Probando...'
                            : `Idempotencia (${activeCustomer.idempotencyBlocked})`}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-2xl border border-orange-200 bg-[#FFFBF5] p-4">
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs font-bold text-stone-700">
                            {paymentType === 'half' ? 'Abono del 50%' : 'Liquidar saldo'}
                          </span>
                          <div className="text-right">
                            <span className="font-display text-2xl font-bold text-[#C2410C]">
                              ${activeChargeDisplay.toFixed(2)} MXN
                            </span>
                            {isDemoPesoMode && activeCreditMxn > 0.01 && (
                              <p className="text-[10px] font-semibold text-green-700">
                                Demo $0.01 (abono real ${activeCreditMxn.toFixed(2)})
                              </p>
                            )}
                          </div>
                        </div>

                        {activeCustomer.status === 'requested' ? (
                          <div className="space-y-3 rounded-2xl border border-orange-200 bg-white p-4 text-center">
                            {activeCustomer.lastMethod === 'qr' && activeCustomer.peyQrDataUrl ? (
                              <>
                                <img
                                  src={activeCustomer.peyQrDataUrl}
                                  alt="QR CoDi"
                                  className="mx-auto h-40 w-40 rounded-xl border border-stone-200 p-1"
                                />
                                <p className="text-xs font-bold text-stone-800">
                                  Escanea este QR en tu app bancaria CoDi
                                </p>
                              </>
                            ) : (
                              <>
                                <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C2410C]" />
                                <p className="text-xs font-bold text-stone-800">
                                  Push enviado al ***{activeCustomer.phoneNumber.slice(-4)}
                                </p>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={confirmingDemo}
                              onClick={() => void handleDemoConfirm()}
                              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-green-700 bg-green-50 py-2.5 text-xs font-bold text-green-900 hover:bg-green-100"
                            >
                              <ShieldCheck className="h-4 w-4 text-green-700" />
                              Simular abono (vista rápida)
                            </button>
                            <p className="text-[10px] text-stone-500">
                              Opcional sin banco a la mano · El cobro CoDi real sigue activo
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPaymentType('full')}
                                className={`cursor-pointer rounded-xl border py-2 text-xs font-bold ${
                                  paymentType === 'full'
                                    ? 'border-[#C2410C] bg-white text-[#C2410C]'
                                    : 'border-stone-200 text-stone-500'
                                }`}
                              >
                                Liquidar todo
                              </button>
                              <button
                                type="button"
                                onClick={() => setPaymentType('half')}
                                className={`cursor-pointer rounded-xl border py-2 text-xs font-bold ${
                                  paymentType === 'half'
                                    ? 'border-[#C2410C] bg-white text-[#C2410C]'
                                    : 'border-stone-200 text-stone-500'
                                }`}
                              >
                                Abonar 50%
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-1 rounded-xl border border-stone-200 bg-white p-1">
                              <button
                                type="button"
                                onClick={() => setPeyMethod('qr')}
                                className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold ${
                                  peyMethod === 'qr'
                                    ? 'bg-[#C2410C] text-white'
                                    : 'text-stone-500'
                                }`}
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                QR
                              </button>
                              <button
                                type="button"
                                onClick={() => setPeyMethod('pn')}
                                className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold ${
                                  peyMethod === 'pn'
                                    ? 'bg-[#C2410C] text-white'
                                    : 'text-stone-500'
                                }`}
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                Push
                              </button>
                            </div>

                            {peyMethod === 'pn' && (
                              <input
                                type="tel"
                                maxLength={14}
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="Celular 10 dígitos"
                                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono text-xs text-stone-900"
                              />
                            )}

                            <button
                              type="button"
                              disabled={charging}
                              onClick={() => void handleChargeCustomer()}
                              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#C2410C] py-3 text-xs font-bold text-white hover:bg-[#9A3412] disabled:opacity-45"
                            >
                              {charging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              {peyMethod === 'qr' ? 'Generar QR de cobro' : 'Enviar Push CoDi'}
                            </button>

                            {pushError && (
                              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
                                <p className="font-bold">No se pudo enviar el Push ({pushError}).</p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPeyMethod('qr');
                                    void handleChargeCustomer('qr');
                                  }}
                                  className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#C2410C] py-2 text-[11px] font-bold text-white"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  Generar QR CoDi en su lugar
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        )}

        <LiveEngineShowcase />
        <ProjectStorySection
          githubRepoUrl={config?.githubRepoUrl}
          onOpenCodeModal={() => setLegalModal('code')}
        />
      </main>

      <footer className="mt-12 border-t border-orange-200/70 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-stone-500 sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-stone-800">
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong>Kelpie Alcalá</strong>.
            </p>
            <p className="text-[11px]">
              <strong>QuincenaYa</strong> integra pagos CoDi® mediante el API de pey. No es un
              producto oficial de pey ni de Banco de México. Comercios y clientes precargados son
              ficticios para demostración.
            </p>
          </div>
          <div className="flex items-center gap-4 font-semibold text-stone-900">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="cursor-pointer hover:underline"
            >
              Aviso de Privacidad
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('howto')}
              className="cursor-pointer hover:underline"
            >
              Cómo funciona
            </button>
          </div>
        </div>
      </footer>

      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-orange-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-stone-900">
                Nuevo cliente en libreta
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="cursor-pointer rounded-full border border-stone-200 p-1.5 text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Nombre completo (ej. Lucía Herrera)"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-stone-900"
              />
              <input
                type="tel"
                maxLength={14}
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="Celular 10 dígitos con CoDi activo"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 font-mono text-stone-900"
              />
              <input
                type="text"
                value={custNote}
                onChange={(e) => setCustNote(e.target.value)}
                placeholder="Consumo anotado (ej. Despensa semanal)"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-stone-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={custDue}
                  onChange={(e) => setCustDue(e.target.value)}
                  placeholder="Fecha corte"
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-stone-900"
                />
                <input
                  type="number"
                  value={custAmt}
                  onChange={(e) => setCustAmt(e.target.value)}
                  placeholder="Monto MXN"
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 font-mono text-stone-900"
                />
              </div>
              <button
                type="button"
                disabled={addingCust || !custName.trim() || custPhone.replace(/\D/g, '').length < 10}
                onClick={() => void handleAddCustomer()}
                className="w-full cursor-pointer rounded-xl bg-[#C2410C] py-3 font-bold text-white hover:bg-[#9A3412] disabled:opacity-45"
              >
                {addingCust ? 'Guardando...' : 'Agregar a la libreta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {legalModal && (
        <LegalModal
          mode={legalModal}
          githubRepoUrl={config?.githubRepoUrl}
          onClose={() => setLegalModal(null)}
        />
      )}
    </div>
  );
}
