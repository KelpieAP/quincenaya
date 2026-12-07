import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import QRCode from 'qrcode';
import type { LedgerEntry, PeyMethod, ShopLedgerDashboard, TabCustomer } from '../shared/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'quincenaya.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  payday_label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  due_label TEXT NOT NULL,
  balance_mxn REAL NOT NULL,
  total_charged_mxn REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'owing',
  active_amount_mxn REAL,
  pending_credit_mxn REAL,
  is_demo_peso_mode INTEGER NOT NULL DEFAULT 1,
  last_method TEXT,
  pey_transaction_id TEXT,
  pey_codi_id TEXT,
  pey_qr_id TEXT,
  pey_qr_data_url TEXT,
  num_ref TEXT,
  receipt_qr_data_url TEXT,
  webhook_deliveries INTEGER NOT NULL DEFAULT 0,
  idempotency_blocked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_mxn REAL NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS processed_webhooks (
  idempotency_key TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  transaction_id TEXT,
  event_type TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  raw_payload TEXT,
  processed_at TEXT NOT NULL
);
`);

interface ShopSeed {
  id: string;
  name: string;
  category: string;
  city: string;
  paydayLabel: string;
  customers: Array<{
    fullName: string;
    phone: string;
    dueLabel: string;
    items: Array<{ description: string; amountMxn: number }>;
    settled?: boolean;
  }>;
}

const SHOPS_SEED: ShopSeed[] = [
  {
    id: 'carniceria-pepe',
    name: 'Carnicería Don Pepe',
    category: 'Carnicería de barrio',
    city: 'Narvarte, CDMX',
    paydayLabel: 'Quincena 15 de diciembre',
    customers: [
      {
        fullName: 'Rosaura Méndez',
        phone: '5511223344',
        dueLabel: 'Quincena 15',
        items: [
          { description: '1 kg Diezmillo + 1/2 kg Chorizo', amountMxn: 245 },
          { description: 'Pechuga sin hueso + Queso panela', amountMxn: 195 },
        ],
      },
      {
        fullName: 'Jorge Salgado',
        phone: '5522334455',
        dueLabel: 'Quincena 15',
        items: [
          { description: '2 kg Arrachera marinada', amountMxn: 480 },
          { description: 'Longaniza y nopales', amountMxn: 140 },
        ],
      },
      {
        fullName: 'Teresa Domínguez',
        phone: '5533445566',
        dueLabel: 'Viernes',
        items: [{ description: 'Bistec de res + chicharrón', amountMxn: 210 }],
      },
      {
        fullName: 'Martín Esquivel',
        phone: '5544556677',
        dueLabel: 'Quincena 15',
        items: [{ description: 'Corte asado familiar', amountMxn: 360 }],
        settled: true,
      },
    ],
  },
  {
    id: 'papeleria-lapiz',
    name: 'Papelería El Lápiz',
    category: 'Papelería y copias',
    city: 'Zapopan, GDL',
    paydayLabel: 'Corte semanal',
    customers: [
      {
        fullName: 'Maestra Claudia',
        phone: '3311223344',
        dueLabel: 'Quincena 15',
        items: [
          { description: '120 copias + 4 engargolados', amountMxn: 185 },
          { description: 'Plumones + cartulinas salón 3B', amountMxn: 145 },
        ],
      },
      {
        fullName: 'Impresiones Arq. Luis',
        phone: '3322334455',
        dueLabel: 'Fin de mes',
        items: [{ description: '6 planos tabloide a color', amountMxn: 290 }],
      },
      {
        fullName: 'Papá de Mateo',
        phone: '3333445566',
        dueLabel: 'Quincena 15',
        items: [{ description: 'Lista útiles escolares parcial', amountMxn: 410 }],
      },
      {
        fullName: 'Lic. Valeria Soto',
        phone: '3344556677',
        dueLabel: 'Liquidado',
        items: [{ description: 'Paquete hojas + folders', amountMxn: 165 }],
        settled: true,
      },
    ],
  },
  {
    id: 'estetica-bella',
    name: 'Estética Bella Studio',
    category: 'Estética y salón',
    city: 'Cumbres, MTY',
    paydayLabel: 'Quincena 15 de diciembre',
    customers: [
      {
        fullName: 'Fernanda Garza',
        phone: '8111223344',
        dueLabel: 'Quincena 15',
        items: [
          { description: 'Retoque balayage + matiz', amountMxn: 650 },
          { description: 'Shampoo matizador 300 ml', amountMxn: 290 },
        ],
      },
      {
        fullName: 'Gaby Trevino',
        phone: '8122334455',
        dueLabel: 'Quincena 15',
        items: [{ description: 'Gelish + pedicure spa', amountMxn: 420 }],
      },
      {
        fullName: 'Andrea Villarreal',
        phone: '8133445566',
        dueLabel: 'Viernes',
        items: [{ description: 'Corte + hidratación keratina', amountMxn: 520 }],
      },
      {
        fullName: 'Mónica Cavazos',
        phone: '8144556677',
        dueLabel: 'Liquidado',
        items: [{ description: 'Diseño de ceja + planchado', amountMxn: 340 }],
        settled: true,
      },
    ],
  },
];

async function buildReceiptQr(customerId: string): Promise<string> {
  return QRCode.toDataURL(
    JSON.stringify({ app: 'QuincenaYa', customerId, status: 'SALDO_EN_CERO' }),
    { width: 200, margin: 1, color: { dark: '#1C1917', light: '#FFFFFF' } }
  );
}

async function seedShop(shop: ShopSeed): Promise<void> {
  db.prepare(
    `INSERT OR REPLACE INTO shops (id, name, category, city, payday_label)
     VALUES (?, ?, ?, ?, ?)`
  ).run(shop.id, shop.name, shop.category, shop.city, shop.paydayLabel);

  const now = new Date().toISOString();
  for (let i = 0; i < shop.customers.length; i++) {
    const c = shop.customers[i];
    const id = `cli_${shop.id}_${i + 1}`;
    const totalCharged = c.items.reduce((a, it) => a + it.amountMxn, 0);
    const settled = Boolean(c.settled);
    const receiptQr = settled ? await buildReceiptQr(id) : null;

    db.prepare(
      `INSERT INTO customers
       (id, shop_id, full_name, phone_number, due_label, balance_mxn, total_charged_mxn,
        status, is_demo_peso_mode, receipt_qr_data_url, webhook_deliveries, idempotency_blocked, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?)`
    ).run(
      id,
      shop.id,
      c.fullName,
      c.phone,
      c.dueLabel,
      settled ? 0 : totalCharged,
      totalCharged,
      settled ? 'settled' : 'owing',
      receiptQr,
      settled ? 1 : 0,
      now
    );

    for (let j = 0; j < c.items.length; j++) {
      const entry = c.items[j];
      db.prepare(
        `INSERT INTO ledger_entries (id, customer_id, description, amount_mxn, kind, created_at)
         VALUES (?, ?, ?, ?, 'charge', ?)`
      ).run(`${id}_ent_${j + 1}`, id, entry.description, entry.amountMxn, now);
    }

    if (settled) {
      db.prepare(
        `INSERT INTO ledger_entries (id, customer_id, description, amount_mxn, kind, created_at)
         VALUES (?, ?, ?, ?, 'payment', ?)`
      ).run(`${id}_pay_seed`, id, 'Liquidación vía CoDi®', totalCharged, now);
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  const row = db.prepare('SELECT COUNT(*) as c FROM shops').get() as { c: number };
  if (row.c === 0) {
    for (const shop of SHOPS_SEED) {
      await seedShop(shop);
    }
  }
}

function mapEntries(customerId: string): LedgerEntry[] {
  const rows = db
    .prepare('SELECT * FROM ledger_entries WHERE customer_id = ? ORDER BY created_at ASC, id ASC')
    .all(customerId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    customerId: String(r.customer_id),
    description: String(r.description),
    amountMxn: Number(r.amount_mxn),
    kind: r.kind as LedgerEntry['kind'],
    createdAt: String(r.created_at),
  }));
}

function mapCustomer(row: Record<string, unknown>): TabCustomer {
  const id = String(row.id);
  return {
    id,
    shopId: String(row.shop_id),
    fullName: String(row.full_name),
    phoneNumber: String(row.phone_number),
    dueLabel: String(row.due_label),
    balanceMxn: Number(row.balance_mxn),
    totalChargedMxn: Number(row.total_charged_mxn),
    status: row.status as TabCustomer['status'],
    activeAmountMxn: row.active_amount_mxn !== null ? Number(row.active_amount_mxn) : null,
    pendingCreditMxn: row.pending_credit_mxn !== null ? Number(row.pending_credit_mxn) : null,
    isDemoPesoMode: Boolean(row.is_demo_peso_mode),
    lastMethod: (row.last_method as PeyMethod | null) ?? null,
    peyTransactionId: (row.pey_transaction_id as string | null) ?? null,
    peyCodiId: (row.pey_codi_id as string | null) ?? null,
    peyQrId: (row.pey_qr_id as string | null) ?? null,
    peyQrDataUrl: (row.pey_qr_data_url as string | null) ?? null,
    numRef: (row.num_ref as string | null) ?? null,
    receiptQrDataUrl: (row.receipt_qr_data_url as string | null) ?? null,
    webhookDeliveries: Number(row.webhook_deliveries || 0),
    idempotencyBlocked: Number(row.idempotency_blocked || 0),
    entries: mapEntries(id),
    createdAt: String(row.created_at),
  };
}

export function listShopsSummary() {
  return db.prepare('SELECT id, name, category, city, payday_label FROM shops').all().map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      name: String(row.name),
      category: String(row.category),
      city: String(row.city),
      paydayLabel: String(row.payday_label),
    };
  });
}

export function getShopDashboard(shopId: string): ShopLedgerDashboard | null {
  const shopRow = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as Record<string, unknown> | undefined;
  if (!shopRow) return null;

  const rows = db
    .prepare('SELECT * FROM customers WHERE shop_id = ? ORDER BY created_at DESC, id ASC')
    .all(shopId) as Array<Record<string, unknown>>;
  const customers = rows.map(mapCustomer);

  const totalReceivableMxn = round2(customers.reduce((a, c) => a + c.balanceMxn, 0));
  const totalCollectedMxn = round2(
    customers.reduce((a, c) => a + Math.max(0, c.totalChargedMxn - c.balanceMxn), 0)
  );
  const settledCount = customers.filter((c) => c.status === 'settled').length;
  const owingCount = customers.filter((c) => c.status === 'owing' && c.balanceMxn > 0).length;
  const savedCommissionMxn = round2(totalCollectedMxn * 0.036 + settledCount * 4.2);

  return {
    id: String(shopRow.id),
    name: String(shopRow.name),
    category: String(shopRow.category),
    city: String(shopRow.city),
    paydayLabel: String(shopRow.payday_label),
    customers,
    totalReceivableMxn,
    totalCollectedMxn,
    settledCount,
    owingCount,
    savedCommissionMxn,
  };
}

export function getCustomerById(customerId: string): TabCustomer | null {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Record<string, unknown> | undefined;
  return row ? mapCustomer(row) : null;
}

export function addCustomer(
  shopId: string,
  input: { fullName: string; phoneNumber: string; dueLabel: string; initialNote: string; initialAmountMxn: number }
): TabCustomer | null {
  const id = `cli_${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  const amount = round2(Math.max(10, input.initialAmountMxn));

  db.prepare(
    `INSERT INTO customers
     (id, shop_id, full_name, phone_number, due_label, balance_mxn, total_charged_mxn,
      status, is_demo_peso_mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'owing', 1, ?)`
  ).run(id, shopId, input.fullName, input.phoneNumber, input.dueLabel, amount, amount, now);

  db.prepare(
    `INSERT INTO ledger_entries (id, customer_id, description, amount_mxn, kind, created_at)
     VALUES (?, ?, ?, ?, 'charge', ?)`
  ).run(`${id}_ent_1`, id, input.initialNote || 'Consumo anotado en libreta', amount, now);

  return getCustomerById(id);
}

export function addFiadoEntry(
  customerId: string,
  input: { description: string; amountMxn: number }
): TabCustomer | null {
  const cust = getCustomerById(customerId);
  if (!cust) return null;
  const amt = round2(Math.max(1, input.amountMxn));
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO ledger_entries (id, customer_id, description, amount_mxn, kind, created_at)
     VALUES (?, ?, ?, ?, 'charge', ?)`
  ).run(`ent_${crypto.randomBytes(4).toString('hex')}`, customerId, input.description, amt, now);

  db.prepare(
    `UPDATE customers
     SET balance_mxn = ?,
         total_charged_mxn = ?,
         status = CASE WHEN status = 'requested' THEN 'requested' ELSE 'owing' END
     WHERE id = ?`
  ).run(round2(cust.balanceMxn + amt), round2(cust.totalChargedMxn + amt), customerId);

  return getCustomerById(customerId);
}

export function markCustomerChargeRequested(
  customerId: string,
  fields: {
    lastMethod: PeyMethod;
    phoneNumber?: string;
    activeAmountMxn: number;
    pendingCreditMxn: number;
    isDemoPesoMode: boolean;
    peyTransactionId?: string;
    peyCodiId?: string;
    peyQrId?: string;
    peyQrDataUrl?: string;
    numRef: string;
  }
): TabCustomer | null {
  db.prepare(
    `UPDATE customers
     SET status = 'requested',
         last_method = ?,
         phone_number = COALESCE(?, phone_number),
         active_amount_mxn = ?,
         pending_credit_mxn = ?,
         is_demo_peso_mode = ?,
         pey_transaction_id = COALESCE(?, pey_transaction_id),
         pey_codi_id = COALESCE(?, pey_codi_id),
         pey_qr_id = COALESCE(?, pey_qr_id),
         pey_qr_data_url = COALESCE(?, pey_qr_data_url),
         num_ref = ?
     WHERE id = ?`
  ).run(
    fields.lastMethod,
    fields.phoneNumber ?? null,
    fields.activeAmountMxn,
    fields.pendingCreditMxn,
    fields.isDemoPesoMode ? 1 : 0,
    fields.peyTransactionId ?? null,
    fields.peyCodiId ?? null,
    fields.peyQrId ?? null,
    fields.peyQrDataUrl ?? null,
    fields.numRef,
    customerId
  );
  return getCustomerById(customerId);
}

export function findCustomerForWebhook(params: {
  customerId?: string;
  transactionId?: string;
  qrId?: string;
  numRef?: string;
}): TabCustomer | null {
  if (params.customerId) {
    const c = getCustomerById(params.customerId);
    if (c) return c;
  }
  if (params.transactionId) {
    const row = db
      .prepare('SELECT * FROM customers WHERE pey_transaction_id = ? LIMIT 1')
      .get(params.transactionId) as Record<string, unknown> | undefined;
    if (row) return mapCustomer(row);
  }
  if (params.qrId) {
    const row = db
      .prepare('SELECT * FROM customers WHERE pey_qr_id = ? LIMIT 1')
      .get(params.qrId) as Record<string, unknown> | undefined;
    if (row) return mapCustomer(row);
  }
  if (params.numRef) {
    const row = db
      .prepare('SELECT * FROM customers WHERE num_ref = ? LIMIT 1')
      .get(params.numRef) as Record<string, unknown> | undefined;
    if (row) return mapCustomer(row);
  }
  return null;
}

export async function confirmCustomerPaymentIdempotently(params: {
  idempotencyKey: string;
  webhookId: string;
  transactionId?: string;
  eventType: string;
  customerId: string;
  rawPayload: string;
}): Promise<{ isDuplicate: boolean; customer: TabCustomer | null; shop: ShopLedgerDashboard | null }> {
  const existing = db
    .prepare('SELECT idempotency_key FROM processed_webhooks WHERE idempotency_key = ?')
    .get(params.idempotencyKey);

  if (existing) {
    db.prepare(
      'UPDATE customers SET webhook_deliveries = webhook_deliveries + 1, idempotency_blocked = idempotency_blocked + 1 WHERE id = ?'
    ).run(params.customerId);
    const customer = getCustomerById(params.customerId);
    return {
      isDuplicate: true,
      customer,
      shop: customer ? getShopDashboard(customer.shopId) : null,
    };
  }

  const current = getCustomerById(params.customerId);
  if (!current) return { isDuplicate: false, customer: null, shop: null };

  const credit = round2(
    current.pendingCreditMxn !== null && current.pendingCreditMxn > 0
      ? Math.min(current.balanceMxn, current.pendingCreditMxn)
      : current.balanceMxn
  );
  const newBalance = round2(Math.max(0, current.balanceMxn - credit));
  const nextStatus = newBalance <= 0 ? 'settled' : 'owing';
  const receiptQr = newBalance <= 0 ? await buildReceiptQr(current.id) : null;
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO processed_webhooks
       (idempotency_key, webhook_id, transaction_id, event_type, customer_id, raw_payload, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.idempotencyKey,
      params.webhookId,
      params.transactionId ?? null,
      params.eventType,
      params.customerId,
      params.rawPayload,
      nowIso
    );

    if (credit > 0) {
      db.prepare(
        `INSERT INTO ledger_entries (id, customer_id, description, amount_mxn, kind, created_at)
         VALUES (?, ?, ?, ?, 'payment', ?)`
      ).run(
        `pay_${crypto.randomBytes(4).toString('hex')}`,
        params.customerId,
        newBalance <= 0 ? 'Liquidación total vía CoDi®' : 'Abono parcial vía CoDi®',
        credit,
        nowIso
      );
    }

    db.prepare(
      `UPDATE customers
       SET balance_mxn = ?,
           status = ?,
           pending_credit_mxn = NULL,
           pey_transaction_id = COALESCE(?, pey_transaction_id),
           receipt_qr_data_url = COALESCE(?, receipt_qr_data_url),
           webhook_deliveries = webhook_deliveries + 1
       WHERE id = ?`
    ).run(newBalance, nextStatus, params.transactionId ?? null, receiptQr, params.customerId);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const updated = getCustomerById(params.customerId)!;
  return {
    isDuplicate: false,
    customer: updated,
    shop: getShopDashboard(updated.shopId),
  };
}

export async function resetShop(shopId: string): Promise<ShopLedgerDashboard | null> {
  const seed = SHOPS_SEED.find((s) => s.id === shopId);
  if (!seed) return null;

  db.prepare('DELETE FROM processed_webhooks WHERE customer_id IN (SELECT id FROM customers WHERE shop_id = ?)').run(shopId);
  db.prepare('DELETE FROM ledger_entries WHERE customer_id IN (SELECT id FROM customers WHERE shop_id = ?)').run(shopId);
  db.prepare('DELETE FROM customers WHERE shop_id = ?').run(shopId);
  await seedShop(seed);
  return getShopDashboard(shopId);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
