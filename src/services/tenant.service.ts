import { getDatabase } from '../db';

export interface Tenant {
  id: string;
  name: string;
  email: string;
  plan: 'Free' | 'Pro';
  status: 'active' | 'canceled' | 'past_due';
  stripe_customer_id?: string;
  stripe_subscription_id?: string;
  created_at: string;
  updated_at: string;
}

export function getTenantById(tenantId: string, dbPath?: string): Tenant | null {
  const db = getDatabase(dbPath);
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenantId) as Tenant | undefined;
  return tenant || null;
}

export function getTenantByStripeCustomerId(stripeCustomerId: string, dbPath?: string): Tenant | null {
  const db = getDatabase(dbPath);
  const tenant = db.prepare('SELECT * FROM tenants WHERE stripe_customer_id = ?').get(stripeCustomerId) as Tenant | undefined;
  return tenant || null;
}

export function updateTenantPlan(
  tenantId: string,
  plan: 'Free' | 'Pro',
  status: 'active' | 'canceled' | 'past_due',
  stripeSubscriptionId?: string,
  dbPath?: string
): void {
  const db = getDatabase(dbPath);
  db.prepare(`
    UPDATE tenants
    SET plan = ?, status = ?, stripe_subscription_id = COALESCE(?, stripe_subscription_id), updated_at = datetime('now')
    WHERE id = ?
  `).run(plan, status, stripeSubscriptionId || null, tenantId);
}
