import { getDatabase } from './index';

export function seedDatabase(dbPath?: string): void {
  const db = getDatabase(dbPath);

  // Clear existing data for fresh seed
  db.prepare('DELETE FROM usage_events').run();
  db.prepare('DELETE FROM idempotency_records').run();
  db.prepare('DELETE FROM processed_webhooks').run();
  db.prepare('DELETE FROM tenants').run();

  const insertTenant = db.prepare(`
    INSERT INTO tenants (id, name, email, plan, status, stripe_customer_id, stripe_subscription_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Demo Tenants
  insertTenant.run(
    'tenant-free-001',
    'Acme Free Corp',
    'free@acme.com',
    'Free',
    'active',
    'cus_test_free_001',
    null
  );

  insertTenant.run(
    'tenant-near-quota-002',
    'Near Quota Labs',
    'near_quota@labs.com',
    'Free',
    'active',
    'cus_test_near_002',
    null
  );

  insertTenant.run(
    'tenant-pro-003',
    'Global Pro Tech',
    'pro@globaltech.com',
    'Pro',
    'active',
    'cus_test_pro_003',
    'sub_test_pro_003'
  );

  // Seed usage events for tenant-near-quota-002 (999 API calls used out of 1000 limit)
  const insertUsage = db.prepare(`
    INSERT INTO usage_events (id, tenant_id, event_type, api_calls, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, total_tokens, idempotency_key, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  insertUsage.run(
    'evt-seed-999',
    'tenant-near-quota-002',
    'api_call',
    999,
    0,
    0,
    0,
    0,
    0,
    'seed-idempotency-key-near-quota'
  );

  console.log('Database successfully seeded with demo tenants and initial usage records.');
}

if (require.main === module) {
  seedDatabase();
}
