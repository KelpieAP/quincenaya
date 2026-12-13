import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { PeyClient } from './peyClient.js';
import type { PeyMethod, SystemConfigStatus } from '../shared/types.js';
import {
  addCustomer,
  addFiadoEntry,
  confirmCustomerPaymentIdempotently,
  ensureSeeded,
  findCustomerForWebhook,
  getCustomerById,
  getShopDashboard,
  listShopsSummary,
  markCustomerChargeRequested,
  resetShop,
} from './db.js';
import { shopHub } from './events.js';

const PORT = Number(process.env.PORT || 3006);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const GITHUB_REPO_URL = (process.env.GITHUB_REPO_URL || '').trim();

const peyClient = new PeyClient({
  apiKey: process.env.PEY_API_KEY,
  webhookSecret: process.env.PEY_WEBHOOK_SECRET,
  bankAccountId: process.env.PEY_BANK_ACCOUNT_ID,
});

const app = express();
app.use(cors());

/**
 * 1. WEBHOOK OFICIAL DE PEY (Standard Webhooks)
 */
app.post(
  '/api/webhooks/pey',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body || {});

    try {
      const { verified, webhookId, payload } = peyClient.verifyWebhook(rawBody, req.headers);

      const metadataCustomerId =
        payload.metadata && typeof payload.metadata.customerId === 'string'
          ? payload.metadata.customerId
          : undefined;

      const customer = findCustomerForWebhook({
        customerId: metadataCustomerId,
        transactionId: payload.transactionId,
        qrId: payload.codiQrId || payload.id,
        numRef: payload.numRef,
      });

      if (!customer) {
        res.status(200).json({ received: true, matched: false, webhookId });
        return;
      }

      const idempotencyKey = payload.transactionId
        ? `tx:${payload.transactionId}`
        : `wh:${webhookId}`;

      const result = await confirmCustomerPaymentIdempotently({
        idempotencyKey,
        webhookId,
        transactionId: payload.transactionId,
        eventType: payload.type || 'codi.payment_received',
        customerId: customer.id,
        rawPayload: rawBody,
      });

      if (result.isDuplicate) {
        if (result.customer && result.shop) {
          shopHub.emit(result.customer.shopId, 'idempotency_blocked', {
            customer: result.customer,
            shop: result.shop,
          });
        }
        res.status(200).json({
          received: true,
          idempotentSkip: true,
          message: 'Abono ya conciliado previamente; duplicado ignorado.',
        });
        return;
      }

      if (result.customer && result.shop) {
        shopHub.emit(result.customer.shopId, 'customer_paid', {
          customer: result.customer,
          shop: result.shop,
          verified,
        });
      }

      res.status(200).json({
        received: true,
        verified,
        customerId: result.customer?.id,
        balanceMxn: result.customer?.balanceMxn,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firma de webhook inválida';
      res.status(400).json({ error: msg });
    }
  }
);

app.use(express.json({ limit: '1mb' }));

/**
 * 2. CONFIGURACIÓN DEL SISTEMA
 */
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'quincenaya',
    peyMode: peyClient.isProduction ? 'production' : 'sandbox',
    hasWebhookSecret: peyClient.hasWebhookSecret,
  });
});

app.get('/api/config', (_req, res) => {
  const status: SystemConfigStatus = {
    peyMode: peyClient.isProduction ? 'production' : 'sandbox',
    hasWebhookSecret: peyClient.hasWebhookSecret,
    publicBaseUrl: PUBLIC_BASE_URL,
    webhookEndpoint: `${PUBLIC_BASE_URL}/api/webhooks/pey`,
    githubRepoUrl: GITHUB_REPO_URL || undefined,
  };
  res.json(status);
});

/**
 * 3. NEGOCIOS Y LIBRETAS EN TIEMPO REAL
 */
app.get('/api/shops', (_req, res) => {
  res.json({ shops: listShopsSummary() });
});

app.get('/api/shops/:id', (req, res) => {
  const shop = getShopDashboard(req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'Negocio no encontrado.' });
    return;
  }
  res.json({ shop });
});

app.get('/api/shops/:id/stream', (req, res) => {
  const shop = getShopDashboard(req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'Negocio no encontrado.' });
    return;
  }
  const unsubscribe = shopHub.subscribe(shop.id, res);
  req.on('close', unsubscribe);
});

app.post('/api/shops/:id/customers', (req, res) => {
  const shop = getShopDashboard(req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'Negocio no encontrado.' });
    return;
  }
  const { fullName, phoneNumber, dueLabel, initialNote, initialAmountMxn } = req.body as {
    fullName?: string;
    phoneNumber?: string;
    dueLabel?: string;
    initialNote?: string;
    initialAmountMxn?: number;
  };
  const cleanPhone = (phoneNumber || '').replace(/\D/g, '').slice(-10);
  if (!fullName || !fullName.trim() || !/^[0-9]{10}$/.test(cleanPhone)) {
    res.status(400).json({ error: 'Ingresa nombre completo y celular de 10 dígitos.' });
    return;
  }

  const customer = addCustomer(shop.id, {
    fullName: fullName.trim(),
    phoneNumber: cleanPhone,
    dueLabel: dueLabel?.trim() || 'Quincena 15',
    initialNote: initialNote?.trim() || 'Consumo anotado en libreta',
    initialAmountMxn: Number(initialAmountMxn) > 0 ? Number(initialAmountMxn) : 250,
  });

  const updated = getShopDashboard(shop.id)!;
  shopHub.emit(shop.id, 'shop_updated', { shop: updated });
  res.status(201).json({ customer, shop: updated });
});

app.post('/api/shops/:id/reset', async (req, res) => {
  const shop = await resetShop(req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'Negocio no encontrado.' });
    return;
  }
  shopHub.emit(shop.id, 'shop_updated', { shop });
  res.json({ shop });
});

/**
 * 4. ANOTAR NUEVO FIADO EN LA CUENTA DE UN CLIENTE
 */
app.post('/api/customers/:id/entries', (req, res) => {
  const { description, amountMxn } = req.body as { description?: string; amountMxn?: number };
  if (!description?.trim() || !amountMxn || Number(amountMxn) <= 0) {
    res.status(400).json({ error: 'Indica descripción y monto mayor a 0.' });
    return;
  }
  const updatedCustomer = addFiadoEntry(req.params.id, {
    description: description.trim(),
    amountMxn: Number(amountMxn),
  });
  if (!updatedCustomer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  const updatedShop = getShopDashboard(updatedCustomer.shopId)!;
  shopHub.emit(updatedCustomer.shopId, 'shop_updated', { shop: updatedShop });
  res.status(201).json({ customer: updatedCustomer, shop: updatedShop });
});

/**
 * 5. COBRAR SALDO O ABONO EN QUINCENA (PUSH /codi/pn O QR /codi/qr)
 */
app.post('/api/customers/:id/charge', async (req, res) => {
  const customer = getCustomerById(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  if (customer.balanceMxn <= 0) {
    res.status(400).json({ error: 'Este cliente no tiene saldo pendiente.' });
    return;
  }

  const shop = getShopDashboard(customer.shopId)!;
  const { peyMethod, phoneNumber, paymentType, isDemoPesoMode } = req.body as {
    peyMethod?: PeyMethod;
    phoneNumber?: string;
    paymentType?: 'full' | 'half';
    isDemoPesoMode?: boolean;
  };

  const method: PeyMethod = peyMethod === 'qr' ? 'qr' : 'pn';
  const useDemoPeso = Boolean(isDemoPesoMode);
  const creditAmount =
    paymentType === 'half'
      ? Math.max(1, Math.round((customer.balanceMxn / 2) * 100) / 100)
      : customer.balanceMxn;
  const chargeAmount = useDemoPeso ? 0.01 : creditAmount;
  const targetPhone = (phoneNumber || customer.phoneNumber).replace(/\D/g, '').slice(-10);
  const numRef = String(Math.floor(1000000 + Math.random() * 8999999)).slice(0, 7);
  const concept = `${shop.name} ${paymentType === 'half' ? 'Abono' : 'Saldo'}`.slice(0, 40);

  try {
    if (method === 'pn') {
      const push = await peyClient.createPushNotification({
        amount: chargeAmount,
        phoneNumber: targetPhone,
        concept,
        expiration: 360,
        numRef,
        metadata: { customerId: customer.id, shopId: shop.id },
      });

      const updatedCustomer = markCustomerChargeRequested(customer.id, {
        lastMethod: 'pn',
        phoneNumber: targetPhone,
        activeAmountMxn: chargeAmount,
        pendingCreditMxn: creditAmount,
        isDemoPesoMode: useDemoPeso,
        peyTransactionId: push.transactionId,
        peyCodiId: push.codiId,
        numRef,
      })!;

      const updatedShop = getShopDashboard(shop.id)!;
      shopHub.emit(shop.id, 'shop_updated', { shop: updatedShop });
      res.json({ customer: updatedCustomer, shop: updatedShop });
      return;
    }

    const qr = await peyClient.createQrCharge({
      amount: chargeAmount,
      concept,
      expiration: 600,
      numRef,
      metadata: { customerId: customer.id, shopId: shop.id },
    });

    const updatedCustomer = markCustomerChargeRequested(customer.id, {
      lastMethod: 'qr',
      activeAmountMxn: chargeAmount,
      pendingCreditMxn: creditAmount,
      isDemoPesoMode: useDemoPeso,
      peyQrId: qr.id,
      peyQrDataUrl: qr.qrDataUrl,
      numRef,
    })!;

    const updatedShop = getShopDashboard(shop.id)!;
    shopHub.emit(shop.id, 'shop_updated', { shop: updatedShop });
    res.json({ customer: updatedCustomer, shop: updatedShop });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error generando cobro CoDi' });
  }
});

/**
 * 6. COBRANZA MASIVA EN QUINCENA
 */
app.post('/api/shops/:id/charge-all', async (req, res) => {
  const shop = getShopDashboard(req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'Negocio no encontrado.' });
    return;
  }
  const isDemoPesoMode = Boolean((req.body as { isDemoPesoMode?: boolean })?.isDemoPesoMode);
  const owingCustomers = shop.customers.filter((c) => c.balanceMxn > 0 && c.status === 'owing');

  let sentCount = 0;
  const errors: string[] = [];

  for (const c of owingCustomers) {
    const chargeAmount = isDemoPesoMode ? 0.01 : c.balanceMxn;
    const numRef = String(Math.floor(1000000 + Math.random() * 8999999)).slice(0, 7);
    try {
      const push = await peyClient.createPushNotification({
        amount: chargeAmount,
        phoneNumber: c.phoneNumber,
        concept: `${shop.name} Quincena`.slice(0, 40),
        expiration: 360,
        numRef,
        metadata: { customerId: c.id, shopId: shop.id },
      });
      markCustomerChargeRequested(c.id, {
        lastMethod: 'pn',
        activeAmountMxn: chargeAmount,
        pendingCreditMxn: c.balanceMxn,
        isDemoPesoMode,
        peyTransactionId: push.transactionId,
        peyCodiId: push.codiId,
        numRef,
      });
      sentCount++;
    } catch (err) {
      errors.push(`${c.fullName}: ${err instanceof Error ? err.message : 'Error'}`);
    }
  }

  const updated = getShopDashboard(shop.id)!;
  shopHub.emit(shop.id, 'shop_updated', { shop: updated });
  res.json({ sentCount, errors, shop: updated });
});

/**
 * 7. POLLING DE ESTATUS EN PEY + SANDBOX + DEMO CONFIRM + IDEMPOTENCIA
 */
app.post('/api/customers/:id/check-status', async (req, res) => {
  const customer = getCustomerById(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  if (customer.status !== 'requested') {
    res.json({ paid: customer.balanceMxn === 0, customer, shop: getShopDashboard(customer.shopId) });
    return;
  }
  if (!peyClient.isProduction) {
    res.json({ paid: false, customer });
    return;
  }

  try {
    const check =
      customer.lastMethod === 'pn' && customer.peyTransactionId
        ? await peyClient.checkPushTransactionStatus(customer.peyTransactionId)
        : customer.lastMethod === 'qr' && customer.peyQrId
          ? await peyClient.checkQrTransactionStatus(customer.peyQrId)
          : { paid: false };

    if (!check.paid) {
      res.json({ paid: false, customer });
      return;
    }

    const txId = check.transactionId || customer.peyTransactionId || `poll_${customer.id}`;
    const result = await confirmCustomerPaymentIdempotently({
      idempotencyKey: `tx:${txId}`,
      webhookId: `poll_${Date.now()}`,
      transactionId: txId,
      eventType: customer.lastMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
      customerId: customer.id,
      rawPayload: JSON.stringify(check.raw || { polled: true, txId }),
    });

    if (!result.isDuplicate && result.customer && result.shop) {
      shopHub.emit(customer.shopId, 'customer_paid', {
        customer: result.customer,
        shop: result.shop,
        verified: true,
      });
    }

    res.json({ paid: true, customer: result.customer, shop: result.shop });
  } catch {
    res.json({ paid: false, customer });
  }
});

app.post('/api/customers/:id/sandbox-confirm', async (req, res) => {
  if (peyClient.isProduction) {
    res.status(403).json({
      error: 'Deshabilitado en producción. El abono se concilia únicamente por webhook de pey.',
    });
    return;
  }
  const customer = getCustomerById(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  const txId = customer.peyTransactionId || `01SBX${crypto.randomBytes(10).toString('hex').toUpperCase()}`;
  const result = await confirmCustomerPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `msg_sbx_${crypto.randomBytes(4).toString('hex')}`,
    transactionId: txId,
    eventType: customer.lastMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    customerId: customer.id,
    rawPayload: JSON.stringify({ transactionId: txId, sandbox: true, customerId: customer.id }),
  });

  if (!result.isDuplicate && result.customer && result.shop) {
    shopHub.emit(customer.shopId, 'customer_paid', {
      customer: result.customer,
      shop: result.shop,
      verified: true,
    });
  }
  res.json({ ok: true, customer: result.customer, shop: result.shop });
});

app.post('/api/customers/:id/demo-confirm', async (req, res) => {
  const customer = getCustomerById(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  const txId = customer.peyTransactionId || `01DEMO${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const result = await confirmCustomerPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `msg_demo_${crypto.randomBytes(4).toString('hex')}`,
    transactionId: txId,
    eventType: customer.lastMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    customerId: customer.id,
    rawPayload: JSON.stringify({ transactionId: txId, demoSimulated: true, customerId: customer.id }),
  });

  if (!result.isDuplicate && result.customer && result.shop) {
    shopHub.emit(customer.shopId, 'customer_paid', {
      customer: result.customer,
      shop: result.shop,
      verified: true,
    });
  }
  res.json({ ok: true, demoSimulated: true, customer: result.customer, shop: result.shop });
});

app.post('/api/customers/:id/test-idempotency', async (req, res) => {
  const customer = getCustomerById(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }
  const txId = customer.peyTransactionId || `tx_${customer.id}`;
  const result = await confirmCustomerPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `replay_${Date.now()}`,
    transactionId: txId,
    eventType: customer.lastMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    customerId: customer.id,
    rawPayload: JSON.stringify({ replayTest: true, transactionId: txId }),
  });
  if (result.customer && result.shop) {
    shopHub.emit(customer.shopId, 'idempotency_blocked', {
      customer: result.customer,
      shop: result.shop,
    });
  }
  res.json({ idempotentSkip: result.isDuplicate, customer: result.customer, shop: result.shop });
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

await ensureSeeded();

app.listen(PORT, () => {
  console.log(`\n📒 QuincenaYa corriendo en http://localhost:${PORT}`);
  console.log(`   • Modo CoDi:   ${peyClient.isProduction ? 'PRODUCCIÓN REAL (api.pey.mx)' : 'SANDBOX LOCAL (agrega PEY_API_KEY en .env para producción)'}`);
  console.log(`   • Webhook URL: ${PUBLIC_BASE_URL}/api/webhooks/pey\n`);
});
