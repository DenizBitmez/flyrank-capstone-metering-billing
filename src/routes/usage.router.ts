import { Router, Request, Response } from 'express';
import { getTenantUsageRollup } from '../services/cost.service';

export const usageRouter = Router();

const handleUsageRequest = (req: Request, res: Response): void => {
  const tenantId =
    (req.headers['x-tenant-id'] as string) ||
    (req.query.tenant_id as string) ||
    (req.query.tenantId as string) ||
    'tenant-free-001';

  try {
    const summary = getTenantUsageRollup(tenantId);
    res.status(200).json(summary);
  } catch (error: any) {
    if (error.message && error.message.includes('not found')) {
      res.status(404).json({ success: false, message: error.message, error: 'tenant_not_found' });
    } else {
      res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
  }
};

usageRouter.get('/api/v1/usage', handleUsageRequest);
usageRouter.get('/usage', handleUsageRequest);
