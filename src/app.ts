import express from 'express';
import cors from 'cors';
import { meterRouter } from './routes/meter.router';
import { usageRouter } from './routes/usage.router';
import { checkoutRouter } from './routes/checkout.router';
import { webhookRouter } from './routes/webhook.router';

export function createApp(): express.Application {
  const app = express();

  app.use(cors());

  // Special raw parser for Stripe Webhooks signature verification
  app.use('/webhooks/stripe', express.raw({ type: 'application/json' }));

  // General JSON parser for standard endpoints
  app.use(express.json());

  // Mount routers
  app.use(meterRouter);
  app.use(usageRouter);
  app.use(checkoutRouter);
  app.use(webhookRouter);

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  return app;
}
