import { Router, Request, Response } from 'express';
import { verifyAndProcessStripeWebhook } from '../services/stripe.service';

export const webhookRouter = Router();

webhookRouter.post(
  '/webhooks/stripe',
  (req: Request, res: Response): void => {
    const signature = req.headers['stripe-signature'] as string | undefined;
    
    // express.raw() populates req.body as Buffer
    const rawBody = req.body;

    const result = verifyAndProcessStripeWebhook(rawBody, signature);

    res.status(result.status).json({
      message: result.message,
      duplicate: result.duplicate,
      event_type: result.event_type,
    });
  }
);
