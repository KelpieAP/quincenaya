import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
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
import { CompactMenu } from './components/CompactMenu';
import { RevealSection } from './components/RevealSection';
import { ReceiptModal } from './components/ReceiptModal';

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
  const [pushError, setPushError] = useState<string | null>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);
  const [testingIdemp, setTestingIdemp] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [newDesc, setNewDesc] = useState('');
  const [newAmt, setNewAmt] = useState('');
  const [addingEntry, setAddingEntry] = useState(false);

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custDue, setCustDue] = useState('Quincena 15');
  const [custNote, setCustNote] = useState('');
  const [custAmt, setCustAmt] = useState('250');
  const [addingCust, setAddingCust] = useState(false);

  const [legalModal, setLegalModal] = useState<'privacy' | 'howto' | 'code' | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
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
      showToast('ok', `Abono CoDi conciliado: ${data.customer.fullName} · Saldo $${data.customer.balanceMxn.toFixed(2)}`);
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

  useEffect(() => {
    if (!activeCustomer || activeCustomer.status !== 'requested' || config?.peyMode !== 'production') {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/customers/${activeCustomer.id}/check-status`, { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as { paid?: boolean; shop?: ShopLedgerDashboard };
        if (data.paid && data.shop) setShop(data.shop);
      } catch {
        // ignore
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
    try {
      const res = await fetch(`/api/shops/${shop.id}/charge-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDemoPesoMode }),
      });
      const data = (await res.json()) as { sentCount: number; errors: string[]; shop: ShopLedgerDashboard };
      if (data.shop) setShop(data.shop);
      if (data.errors?.length && data.sentCount === 0) {
        showToast('err', 'Los teléfonos precargados son ficticios. Usa "+ Nuevo cliente" o genera un QR.');
      } else {
        showToast('ok', `Cobros de quincena enviados: ${data.sentCount}`);
      }
    } catch {
      // ignore
    }
  };

  const handleDemoConfirm = async () => {
    if (!activeCustomer) return;
    setConfirmingDemo(true);
    try {
      const res = await fetch(`/api/customers/${activeCustomer.id}/demo-confirm`, { method: 'POST' });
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
      const data = (await res.json()) as { customer?: TabCustomer; shop?: ShopLedgerDashboard; error?: string };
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

  if (standaloneCustomerId && shop && activeCustomer) {
    const isSettled = activeCustomer.balanceMxn <= 0;
    const creditMxn =
      paymentType === 'half'
        ? Math.max(1, Math.round((activeCustomer.balanceMxn / 2) * 100) / 100)
        : activeCustomer.balanceMxn;
    const chargeDisplay = isDemoPesoMode ? 0.01 : creditMxn;

    return (
      <div className="notebook-paper min-h-screen px-4 py-6 text-[#292018]">
        {toast && (
          <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[80] pointer-events-auto rounded-xl border-2 border-[#292018] bg-white px-4 py-3 text-xs font-semibold shadow-lg">
            {toast.text}
          </div>
        )}
        <div className="mx-auto max-w-md space-y-5">
          <div className="fiado-card rounded-2xl border-2 border-[#292018] bg-white p-6">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
              {shop.name} · {activeCustomer.dueLabel}
            </p>
            <h1 className="font-editorial mt-1 text-3xl font-bold">{activeCustomer.fullName}</h1>
            <div className="mt-4 flex items-baseline justify-between rounded-xl border border-[#E8D9B5] bg-[#FFFBF0] p-4">
              <span className="text-xs text-[#786552]">Saldo pendiente</span>
              <span className={`text-3xl font-extrabold ${isSettled ? 'text-[#15803D]' : 'text-[#EA580C]'}`}>
                ${activeCustomer.balanceMxn.toFixed(2)}
              </span>
            </div>
            {isSettled ? (
              <div className="mt-5 rounded-xl bg-[#15803D] p-5 text-center text-white">
                <CheckCircle2 className="mx-auto h-8 w-8" />
                <p className="mt-2 text-lg font-bold">¡Cuenta al corriente!</p>
              </div>
            ) : activeCustomer.status === 'requested' ? (
              <div className="mt-5 space-y-3 rounded-xl border border-[#E8D9B5] bg-[#FFFBF0] p-4 text-center">
                {activeCustomer.peyQrDataUrl && <img src={activeCustomer.peyQrDataUrl} alt="QR CoDi" className="mx-auto h-44 w-44 rounded-xl bg-white p-1.5" />}
                <button type="button" disabled={confirmingDemo} onClick={() => void handleDemoConfirm()} className="w-full cursor-pointer rounded-xl border border-[#15803D] bg-green-50 py-2.5 text-xs font-bold text-[#15803D]">
                  Simular abono (vista rápida)
                </button>
              </div>
            ) : (
              <button type="button" disabled={charging} onClick={() => void handleChargeCustomer('qr')} className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#EA580C] py-3.5 text-sm font-bold text-white">
                <QrCode className="h-4 w-4" /> Pagar ${chargeDisplay.toFixed(2)} con QR CoDi
              </button>
            )}
          </div>
          <div className="space-y-2 text-center text-[11px] text-[#786552]">
            <button type="button" onClick={() => { setStandaloneCustomerId(null); const u = new URL(window.location.href); u.searchParams.delete('vista'); u.searchParams.delete('cliente'); window.history.replaceState({}, '', u.toString()); }} className="cursor-pointer font-bold text-[#EA580C] underline">
              ← Volver a la libreta completa
            </button>
            <p>Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por <strong>Kelpie Alcalá</strong>.</p>
            <button type="button" onClick={() => setLegalModal('privacy')} className="cursor-pointer underline">Aviso de Privacidad</button>
          </div>
        </div>
        {legalModal && <LegalModal mode={legalModal} githubRepoUrl={config?.githubRepoUrl} onClose={() => setLegalModal(null)} />}

      {showReceiptModal && shop && activeCustomer && (
        <ReceiptModal
          onClose={() => setShowReceiptModal(false)}
          accentColor="#15803D"
          badgeText="ABONO CODI® LIQUIDADO · $0.00 COMISIÓN"
          title={shop.name}
          subtitle={`${shop.city} · ${shop.paydayLabel}`}
          folio={activeCustomer.numRef || activeCustomer.id}
          rows={[
            { label: 'Cliente', value: activeCustomer.fullName, bold: true },
            { label: 'Corte', value: activeCustomer.dueLabel === 'Quincena 15 de diciembre' ? 'Quincena en curso' : activeCustomer.dueLabel },
            { label: 'Saldo restante', value: `$${activeCustomer.balanceMxn.toFixed(2)} MXN` },
            { label: 'Comisión bancaria', value: '$0.00 MXN' },
          ]}
          items={activeCustomer.entries.map((e) => ({
            label: e.description,
            amount: e.kind === 'payment' ? `-$${e.amountMxn.toFixed(2)}` : `$${e.amountMxn.toFixed(2)}`,
          }))}
          totalLabel="Saldo en libreta"
          totalValue={`$${activeCustomer.balanceMxn.toFixed(2)} MXN`}
          demoNote={
            isDemoPesoMode
              ? 'Modo Demo Jurado: cobro real enviado a Banxico CoDi® por $0.01 MXN'
              : undefined
          }
          qrDataUrl={activeCustomer.receiptQrDataUrl}
          qrCaption="Comprobante QR de cuenta al corriente"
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
    <div className="notebook-paper relative min-h-screen text-[#292018] md:border-l-[38px] md:border-[#FDE68A]">
      {/* Red Notebook Margin Line */}
      <div className="pointer-events-none fixed top-0 bottom-0 left-6 hidden w-0.5 bg-[#FCA5A5] md:block" />

      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[80] pointer-events-auto max-w-sm rounded-xl border-2 border-[#292018] bg-white px-4 py-3 text-xs font-semibold shadow-lg">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${toast.type === 'ok' ? 'bg-green-600' : 'bg-orange-600'}`} />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Notebook Header */}
      <header className="sticky top-0 z-30 border-b-2 border-[#E8D9B5] bg-[#FFFBF0]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-10">
          <div>
            <span className="text-xl font-extrabold tracking-tight">QuincenaYa</span>
            <span className="hidden text-sm font-medium text-[#92400E] sm:inline">
              {' '}· {shop?.name || 'Libreta de Tiendita'}
            </span>
          </div>

          <div className="flex items-center gap-5 text-sm font-semibold">
            <a href="#libreta-clientes" className="hidden hover:text-[#EA580C] sm:inline">Libreta digital</a>
            <a href="#recordatorio-wa" className="hidden hover:text-[#15803D] sm:inline">Recordatorios</a>
            <CompactMenu
              isDemoPesoMode={isDemoPesoMode}
              onToggleDemoPeso={() => {
                setIsDemoPesoMode((v) => {
                  const next = !v;
                  showToast('ok', next ? 'Modo Jurado ($0.01 MXN) activado.' : 'Modo Monto Real activado.');
                  return next;
                });
              }}
              peyMode={config?.peyMode}
              videoUrl="https://youtu.be/mBbYZ0C3nG8"
              githubRepoUrl={config?.githubRepoUrl}
              onAddCustomer={() => setShowAddCustomer(true)}
              onBatchCharge={() => void handleBatchCharge()}
              owingCount={shop?.owingCount ?? 0}
              onReset={shop ? () => void handleReset() : undefined}
              resetting={resetting}
              onOpenHowTo={() => setLegalModal('howto')}
              onOpenCode={() => setLegalModal('code')}
              onOpenPrivacy={() => setLegalModal('privacy')}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-5 py-10 sm:px-10">
        {/* Hero + Summary Card */}
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-block rounded-full bg-[#FEF3C7] px-3.5 py-1 text-xs font-extrabold text-[#92400E]">
              ADIÓS AL CUADERNO DE FIADO
            </span>
            <h1 className="font-editorial text-5xl leading-[1.02] font-bold sm:text-6xl">
              Cobra tu libreta por WhatsApp y CoDi®.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#57483A]">
              Tus clientes vecinos abonan directo desde su celular cada quincena y el saldo de tu
              tiendita baja al instante sin comisiones.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {shops.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectShop(s.id)}
                  className={`cursor-pointer rounded-full border-2 px-3.5 py-1.5 text-xs font-bold transition ${
                    s.id === activeShopId
                      ? 'border-[#292018] bg-[#292018] text-[#FDE68A]'
                      : 'border-[#D9C48C] bg-white text-[#57483A] hover:border-[#292018]'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          {shop && (
            <div className="fiado-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#292018] bg-white p-6 lg:col-span-5">
              <div>
                <div className="text-[11px] font-bold tracking-wider text-[#92400E] uppercase">
                  Por cobrar esta quincena
                </div>
                <div className="mt-1 text-4xl font-extrabold">
                  ${shop.totalReceivableMxn.toLocaleString('es-MX')} MXN
                </div>
                <div className="mt-1 text-xs font-bold text-[#15803D]">
                  ● {shop.customers.length} clientes en libreta · $0 comisión
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCustomer(true)}
                className="cursor-pointer rounded-xl bg-[#EA580C] px-4 py-3 text-xs font-bold text-white hover:bg-[#C2410C]"
              >
                + Anotar fiado
              </button>
            </div>
          )}
        </section>

        {loading || !shop ? (
          <div className="flex h-80 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#EA580C]" />
          </div>
        ) : (
          <>
            {/* Customer Fiado Cards + Checkout Sheet */}
            <RevealSection>
              <div id="libreta-clientes" className="grid items-start gap-7 lg:grid-cols-12">
                {/* Left 7 Cols: Customer Cards with ABONO CODI Stamp */}
                <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
                  {shop.customers.map((c) => {
                    const selected = activeCustomer?.id === c.id;
                    const settled = c.balanceMxn <= 0;
                    return (
                      <div
                        key={c.id}
                        onClick={() => setSelectedCustomerId(c.id)}
                        className={`fiado-card cursor-pointer rounded-2xl border-2 border-[#292018] bg-white p-5 ${
                          selected ? 'ring-2 ring-[#EA580C]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <strong className="text-lg">{c.fullName}</strong>
                            <div className="text-xs text-[#786552]">
                              {c.dueLabel} · ***{c.phoneNumber.slice(-4)}
                            </div>
                          </div>
                          {settled ? (
                            <span className="rounded-full bg-green-100 px-2.5 py-1 text-[10px] font-extrabold text-[#15803D]">
                              LIQUIDADO ✓
                            </span>
                          ) : (
                            <span className="stamp-abono rounded border-2 border-[#15803D] px-2 py-0.5 text-[10px] font-extrabold text-[#15803D]">
                              ABONO CODI®
                            </span>
                          )}
                        </div>

                        <div className="my-3 border-t border-dashed border-[#D6C7A3] pt-2.5 text-xs text-[#57483A]">
                          {c.entries[c.entries.length - 1]?.description || 'Consumo registrado'}
                        </div>

                        <div className="flex items-end justify-between">
                          <div>
                            <span className="text-[11px] text-[#786552]">
                              {settled ? 'Saldo actual' : 'Saldo pendiente'}
                            </span>
                            <div className={`text-2xl font-extrabold ${settled ? 'text-[#15803D]' : 'text-[#292018]'}`}>
                              ${c.balanceMxn.toFixed(0)}
                            </div>
                          </div>
                          {!settled && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleChargeCustomer('qr', c);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white"
                            >
                              <QrCode className="h-3.5 w-3.5" /> Cobrar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right 5 Cols: Active Customer Notebook Detail & CoDi Checkout */}
                <aside className="lg:sticky lg:top-24 lg:col-span-5">
                  {activeCustomer && (
                    <div className="fiado-card rounded-2xl border-2 border-[#292018] bg-white p-6">
                      <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#D6C7A3] pb-4">
                        <div>
                          <span className="text-[11px] font-bold tracking-wider text-[#EA580C] uppercase">
                            Hoja de libreta
                          </span>
                          <h2 className="font-editorial text-2xl font-bold">{activeCustomer.fullName}</h2>
                        </div>
                        <a
                          href={`/?negocio=${encodeURIComponent(shop.id)}&cliente=${encodeURIComponent(activeCustomer.id)}&vista=cliente`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#292018] px-3 py-1 text-[11px] font-bold hover:bg-[#FEF6DC]"
                        >
                          Vista cliente <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>

                      <div className="mt-4 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                        {activeCustomer.entries.map((e) => (
                          <div key={e.id} className="flex justify-between rounded-lg bg-[#FFFBF0] px-3 py-2">
                            <span className={e.kind === 'payment' ? 'font-bold text-[#15803D]' : ''}>{e.description}</span>
                            <strong className="font-mono">
                              {e.kind === 'payment' ? `-$${e.amountMxn.toFixed(2)}` : `$${e.amountMxn.toFixed(2)}`}
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 flex gap-2 border-t border-[#E8D9B5] pt-3">
                        <input
                          type="text"
                          value={newDesc}
                          onChange={(e) => setNewDesc(e.target.value)}
                          placeholder="+ Anotar fiado"
                          className="min-w-0 flex-1 rounded-lg border border-[#D9C48C] bg-[#FFFBF0] px-3 py-2 text-xs"
                        />
                        <input
                          type="number"
                          value={newAmt}
                          onChange={(e) => setNewAmt(e.target.value)}
                          placeholder="$"
                          className="w-20 rounded-lg border border-[#D9C48C] bg-[#FFFBF0] px-2.5 py-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          aria-label="Agregar cargo a la libreta"
                          disabled={addingEntry || !newDesc.trim() || Number(newAmt) <= 0}
                          onClick={() => void handleAddEntry()}
                          className="cursor-pointer rounded-lg bg-[#292018] px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {activeCustomer.balanceMxn <= 0 ? (
                        <div className="mt-4 space-y-3 rounded-xl border border-[#15803D] bg-green-50 p-4 text-center">
                          <CheckCircle2 className="mx-auto h-7 w-7 text-[#15803D]" />
                          <p className="font-bold text-[#15803D]">¡Saldo liquidado en $0.00!</p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowReceiptModal(true)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#15803D] px-3.5 py-1.5 text-[11px] font-bold text-white"
                            >
                              <Printer className="h-3.5 w-3.5" /> Ver recibo
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleTestIdempotency()}
                              disabled={testingIdemp}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#15803D] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#15803D]"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" /> Anti-duplicado ({activeCustomer.idempotencyBlocked})
                            </button>
                          </div>
                        </div>
                      ) : activeCustomer.status === 'requested' ? (
                        <div className="mt-4 space-y-3 rounded-xl border border-[#D9C48C] bg-[#FFFBF0] p-4 text-center">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#292018]">{activeCustomer.fullName}</span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                              Abono ${activeCreditMxn.toFixed(2)} MXN{isDemoPesoMode ? ' · Demo $0.01' : ''}
                            </span>
                          </div>
                          {activeCustomer.numRef && (
                            <p className="font-mono text-[10px] text-[#786552]">Ref {activeCustomer.numRef}</p>
                          )}
                          {activeCustomer.lastMethod === 'qr' && activeCustomer.peyQrDataUrl ? (
                            <img src={activeCustomer.peyQrDataUrl} alt="QR CoDi" className="mx-auto h-40 w-40 rounded-xl border border-[#292018] bg-white p-1" />
                          ) : (
                            <p className="text-xs font-bold">Push enviado al ***{activeCustomer.phoneNumber.slice(-4)}</p>
                          )}
                          <button
                            type="button"
                            disabled={confirmingDemo}
                            onClick={() => void handleDemoConfirm()}
                            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#15803D] bg-green-50 py-2.5 text-xs font-bold text-[#15803D]"
                          >
                            <ShieldCheck className="h-4 w-4" /> Simular abono (vista rápida)
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3 rounded-xl border border-[#D9C48C] bg-[#FFFBF0] p-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-bold">{paymentType === 'half' ? 'Abono 50%' : 'Liquidar saldo'}</span>
                            <div className="text-right">
                              <span className="text-2xl font-extrabold text-[#EA580C]">${activeCreditMxn.toFixed(2)} MXN</span>
                              {isDemoPesoMode && (
                                <div className="mt-0.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                                  Demo $0.01
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button type="button" onClick={() => setPaymentType('full')} className={`cursor-pointer rounded-lg border py-1.5 text-xs font-bold ${paymentType === 'full' ? 'border-[#292018] bg-white' : 'border-[#D9C48C] text-[#786552]'}`}>
                              Liquidar todo
                            </button>
                            <button type="button" onClick={() => setPaymentType('half')} className={`cursor-pointer rounded-lg border py-1.5 text-xs font-bold ${paymentType === 'half' ? 'border-[#292018] bg-white' : 'border-[#D9C48C] text-[#786552]'}`}>
                              Abonar 50%
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#D9C48C] bg-white p-1">
                            <button type="button" onClick={() => setPeyMethod('qr')} className={`flex cursor-pointer items-center justify-center gap-1 rounded-md py-1.5 text-xs font-bold ${peyMethod === 'qr' ? 'bg-[#EA580C] text-white' : 'text-[#786552]'}`}>
                              <QrCode className="h-3.5 w-3.5" /> QR
                            </button>
                            <button type="button" onClick={() => setPeyMethod('pn')} className={`flex cursor-pointer items-center justify-center gap-1 rounded-md py-1.5 text-xs font-bold ${peyMethod === 'pn' ? 'bg-[#EA580C] text-white' : 'text-[#786552]'}`}>
                              <Smartphone className="h-3.5 w-3.5" /> Push
                            </button>
                          </div>
                          {peyMethod === 'pn' && (
                            <input type="tel" maxLength={14} value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} placeholder="Celular 10 dígitos" className="w-full rounded-lg border border-[#D9C48C] bg-white px-3 py-2 font-mono text-xs" />
                          )}
                          <button type="button" disabled={charging} onClick={() => void handleChargeCustomer()} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#EA580C] py-3 text-xs font-bold text-white hover:bg-[#C2410C] disabled:opacity-45">
                            {charging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {peyMethod === 'qr' ? 'Generar QR de cobro' : 'Enviar Push CoDi'}
                          </button>
                          {pushError && (
                            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                              <p className="font-bold">{pushError}</p>
                              <button type="button" onClick={() => { setPeyMethod('qr'); void handleChargeCustomer('qr'); }} className="mt-1.5 w-full cursor-pointer rounded bg-[#EA580C] py-1.5 font-bold text-white">
                                Generar QR CoDi en su lugar
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              </div>
            </RevealSection>

            {/* WhatsApp Reminder Strip */}
            {activeCustomer && (
              <RevealSection delayMs={50}>
                <div id="recordatorio-wa" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#15803D] bg-[#ECFDF5] px-6 py-4">
                  <div className="text-sm">
                    {activeCustomer.balanceMxn <= 0 ? (
                      <>
                        <strong className="text-[#15803D]">Comprobante listo para WhatsApp:</strong>{' '}
                        &ldquo;Hola {activeCustomer.fullName}, gracias por tu pago en {shop.name}. Tu cuenta está al corriente ($0.00 pendiente).&rdquo;
                      </>
                    ) : (
                      <>
                        <strong className="text-[#15803D]">Recordatorio listo para WhatsApp:</strong>{' '}
                        &ldquo;Hola {activeCustomer.fullName}, tu saldo en {shop.name} es de $
                        {activeCustomer.balanceMxn.toFixed(2)}. Puedes abonar aquí con CoDi® sin comisión.&rdquo;
                      </>
                    )}
                  </div>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      activeCustomer.balanceMxn <= 0
                        ? `Hola ${activeCustomer.fullName}, gracias por tu pago en ${shop.name}. Tu cuenta está al corriente ($0.00 pendiente). Ver comprobante: ${window.location.origin}/?negocio=${encodeURIComponent(shop.id)}&cliente=${encodeURIComponent(activeCustomer.id)}&vista=cliente`
                        : `Hola ${activeCustomer.fullName}, tu saldo en ${shop.name} es de $${activeCustomer.balanceMxn.toFixed(2)} MXN. Abona con CoDi® ($0 comisión) aquí: ${window.location.origin}/?negocio=${encodeURIComponent(shop.id)}&cliente=${encodeURIComponent(activeCustomer.id)}&vista=cliente`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-xl bg-[#15803D] px-5 py-2.5 text-xs font-bold text-white hover:bg-green-800"
                  >
                    {activeCustomer.balanceMxn <= 0 ? 'Enviar comprobante por WhatsApp →' : 'Enviar enlace →'}
                  </a>
                </div>
              </RevealSection>
            )}

            <RevealSection delayMs={120}>
              <ProjectStorySection
                githubRepoUrl={config?.githubRepoUrl}
                onOpenCodeModal={() => setLegalModal('code')}
              />
            </RevealSection>
          </>
        )}
      </main>

      <footer className="border-t-2 border-[#E8D9B5] bg-[#FFFBF0] py-7">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-[#786552] sm:px-10">
          <div className="space-y-1">
            <p className="font-medium text-[#292018]">
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong>Kelpie Alcalá</strong>.
            </p>
            <p className="text-[11px]">
              <strong>QuincenaYa</strong> integra pagos CoDi® mediante el API de pey. No es un
              producto oficial de pey ni de Banco de México. Comercios y clientes precargados son
              ficticios para demostración.
            </p>
          </div>
          <div className="flex items-center gap-4 font-semibold text-[#292018]">
            <button type="button" onClick={() => setLegalModal('privacy')} className="cursor-pointer hover:underline">
              Aviso de Privacidad
            </button>
            <button type="button" onClick={() => setLegalModal('howto')} className="cursor-pointer hover:underline">
              Cómo funciona
            </button>
          </div>
        </div>
      </footer>

      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-[#292018] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-bold">Nuevo cliente en libreta</h3>
              <button type="button" onClick={() => setShowAddCustomer(false)} className="cursor-pointer rounded p-1 text-stone-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <input type="text" value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Nombre completo (ej. Lucía Herrera)" className="w-full rounded-xl border border-[#D9C48C] bg-[#FFFBF0] px-3.5 py-2.5" />
              <input type="tel" maxLength={14} value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="Celular 10 dígitos" className="w-full rounded-xl border border-[#D9C48C] bg-[#FFFBF0] px-3.5 py-2.5 font-mono" />
              <input type="text" value={custNote} onChange={(e) => setCustNote(e.target.value)} placeholder="Consumo anotado" className="w-full rounded-xl border border-[#D9C48C] bg-[#FFFBF0] px-3.5 py-2.5" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={custDue} onChange={(e) => setCustDue(e.target.value)} placeholder="Fecha corte" className="rounded-xl border border-[#D9C48C] bg-[#FFFBF0] px-3.5 py-2.5" />
                <input type="number" value={custAmt} onChange={(e) => setCustAmt(e.target.value)} placeholder="Monto MXN" className="rounded-xl border border-[#D9C48C] bg-[#FFFBF0] px-3.5 py-2.5 font-mono" />
              </div>
              <button type="button" disabled={addingCust || !custName.trim() || custPhone.replace(/\D/g, '').length < 10} onClick={() => void handleAddCustomer()} className="w-full cursor-pointer rounded-xl bg-[#EA580C] py-3 font-bold text-white disabled:opacity-45">
                {addingCust ? 'Guardando...' : 'Agregar a la libreta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {legalModal && <LegalModal mode={legalModal} githubRepoUrl={config?.githubRepoUrl} onClose={() => setLegalModal(null)} />}

      {showReceiptModal && shop && activeCustomer && (
        <ReceiptModal
          onClose={() => setShowReceiptModal(false)}
          accentColor="#15803D"
          badgeText="ABONO CODI® LIQUIDADO · $0.00 COMISIÓN"
          title={shop.name}
          subtitle={`${shop.city} · ${shop.paydayLabel}`}
          folio={activeCustomer.numRef || activeCustomer.id}
          rows={[
            { label: 'Cliente', value: activeCustomer.fullName, bold: true },
            { label: 'Corte', value: activeCustomer.dueLabel === 'Quincena 15 de diciembre' ? 'Quincena en curso' : activeCustomer.dueLabel },
            { label: 'Saldo restante', value: `$${activeCustomer.balanceMxn.toFixed(2)} MXN` },
            { label: 'Comisión bancaria', value: '$0.00 MXN' },
          ]}
          items={activeCustomer.entries.map((e) => ({
            label: e.description,
            amount: e.kind === 'payment' ? `-$${e.amountMxn.toFixed(2)}` : `$${e.amountMxn.toFixed(2)}`,
          }))}
          totalLabel="Saldo en libreta"
          totalValue={`$${activeCustomer.balanceMxn.toFixed(2)} MXN`}
          demoNote={
            isDemoPesoMode
              ? 'Modo Demo Jurado: cobro real enviado a Banxico CoDi® por $0.01 MXN'
              : undefined
          }
          qrDataUrl={activeCustomer.receiptQrDataUrl}
          qrCaption="Comprobante QR de cuenta al corriente"
        />
      )}
    </div>
  );
}
