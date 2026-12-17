import app from './app.js';
import { env } from './config/env.js';
import { logger } from './shared/logger.js';
import { killExistingServer } from '../scripts/kill-port.js';
import { runDailyAutomaticAttendanceSweep } from './modules/attendance/attendance-automation.service.js';

// Free port from any previously running server before binding
killExistingServer(env.PORT);

const server = app.listen(env.PORT, () => {
  logger.info(`paypeople-api listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);

  // Hourly non-blocking check for organizations with Automatic Attendance enabled
  if (env.NODE_ENV !== 'test') {
    setTimeout(() => runDailyAutomaticAttendanceSweep().catch(() => {}), 5000);
    setInterval(() => runDailyAutomaticAttendanceSweep().catch(() => {}), 60 * 60 * 1000).unref();
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    logger.warn(`Port ${env.PORT} is in use. Killing existing process and restarting...`);
    killExistingServer(env.PORT);
    setTimeout(() => {
      server.close();
      app.listen(env.PORT, () => {
        logger.info(`paypeople-api listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
      });
    }, 500);
  } else {
    logger.error('Server startup error:', err);
  }
});

export default app;
