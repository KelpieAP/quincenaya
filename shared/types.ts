export type CustomerStatus = 'owing' | 'requested' | 'settled';
export type PeyMethod = 'pn' | 'qr';

export interface LedgerEntry {
  id: string;
  customerId: string;
  description: string;
  amountMxn: number;
  kind: 'charge' | 'payment';
  createdAt: string;
}

export interface TabCustomer {
  id: string;
  shopId: string;
  fullName: string;
  phoneNumber: string;
  dueLabel: string;
  balanceMxn: number;
  totalChargedMxn: number;
  status: CustomerStatus;
  activeAmountMxn: number | null;
  pendingCreditMxn: number | null;
  isDemoPesoMode: boolean;
  lastMethod: PeyMethod | null;
  peyTransactionId: string | null;
  peyCodiId: string | null;
  peyQrId: string | null;
  peyQrDataUrl: string | null;
  numRef: string | null;
  receiptQrDataUrl: string | null;
  webhookDeliveries: number;
  idempotencyBlocked: number;
  entries: LedgerEntry[];
  createdAt: string;
}

export interface ShopLedgerDashboard {
  id: string;
  name: string;
  category: string;
  city: string;
  paydayLabel: string;
  customers: TabCustomer[];
  totalReceivableMxn: number;
  totalCollectedMxn: number;
  settledCount: number;
  owingCount: number;
  savedCommissionMxn: number;
}

export interface SystemConfigStatus {
  peyMode: 'production' | 'sandbox';
  hasWebhookSecret: boolean;
  publicBaseUrl: string;
  webhookEndpoint: string;
  githubRepoUrl?: string;
}
