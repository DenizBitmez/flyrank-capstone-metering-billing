import { createApp } from './app';
import { ENV } from './config/env';
import { getDatabase } from './db';
import { seedDatabase } from './db/seed';

const app = createApp();

// Initialize database and seed if required
getDatabase();
seedDatabase();

const server = app.listen(ENV.PORT, () => {
  console.log(`Usage Metering & Billing Engine running on port ${ENV.PORT}`);
  console.log(`Environment: ${ENV.NODE_ENV}`);
});

export default server;
