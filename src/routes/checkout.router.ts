import { Router, Request, Response } from 'express';
import { createCheckoutSession } from '../services/stripe.service';

export const checkoutRouter = Router();

checkoutRouter.post('/api/v1/checkout/session', async (req: Request, res: Response): Promise<void> => {
  const tenantId =
    (req.headers['x-tenant-id'] as string) ||
    req.body.tenant_id ||
    req.body.tenantId ||
    'tenant-free-001';

  try {
    const session = await createCheckoutSession(tenantId);
    res.status(200).json({ success: true, ...session });
  } catch (error: any) {
    if (error.message && error.message.includes('not found')) {
      res.status(404).json({ success: false, message: error.message, error: 'tenant_not_found' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to create checkout session', error: error.message });
    }
  }
});
