import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import session from 'express-session';
import pgSimple from 'connect-pg-simple';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import requestId from './middleware/request-id.js';
import { notFound, errorHandler } from './middleware/errors.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import employeesRoutes from './modules/employees/employees.routes.js';
import contractsRoutes from './modules/contracts/contracts.routes.js';
import schedulesRoutes from './modules/schedules/schedules.routes.js';
import attendanceRoutes from './modules/attendance/attendance.routes.js';
import timeoffRoutes from './modules/timeoff/timeoff.routes.js';
import timeoffAliasRoutes from './modules/timeoff/timeoff-requests.alias.js';
import payrollConfigRoutes from './modules/payroll-config/payroll-config.routes.js';
import payrollRunRoutes from './modules/payroll-run/payroll-run.routes.js';
import payslipsRoutes from './modules/payroll-run/payslips.routes.js';
import meRoutes from './modules/payroll-run/me.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import analyticsRoutes from './modules/reports/analytics.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';
import organizationsRoutes from './modules/organizations/organizations.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import celebrationsRoutes from './modules/celebrations/celebrations.routes.js';
import reimbursementsRoutes from './modules/reimbursements/reimbursements.routes.js';
import advancesRoutes from './modules/advances/advances.routes.js';
import documentsRoutes from './modules/documents/documents.routes.js';
import referencesRoutes from './modules/references/references.routes.js';
import performanceRoutes from './modules/performance/performance.routes.js';
import policiesRoutes from './modules/policies/policies.routes.js';

import swaggerUi from 'swagger-ui-express';
import { swaggerDocument } from './docs/swagger.js';
import { requireAuth } from './middleware/auth.js';
import { requireRole } from './middleware/rbac.js';
import { requireModule } from './middleware/module-guard.js';

const app = express();
const PgSession = pgSimple(session);

// Trust proxy header from Render / cloud reverse proxies for correct IP detection and secure cookies
app.set('trust proxy', 1);

// SEC-05: global abuse-resistance layer (contract §5: 300 req/min/IP) on top
// of the stricter login limiter.
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests', details: [] },
  },
});

app.use(requestId);
app.use(globalLimiter);
app.use(helmet());

// CORS configuration supporting single origin, list of origins, and Vercel preview/production domains
const allowedOrigins = env.WEB_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const isAllowed =
        allowedOrigins.includes(origin) ||
        allowedOrigins.includes('*') ||
        origin.endsWith('.vercel.app') ||
        Boolean(process.env.VERCEL) ||
        (process.env.VERCEL_URL && origin.includes(process.env.VERCEL_URL));

      if (isAllowed) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json());

const isProduction = env.NODE_ENV === 'production';
const sameSiteMode = env.COOKIE_SAME_SITE || (process.env.VERCEL ? 'lax' : (isProduction ? 'none' : 'lax'));
const isSecureCookie = isProduction || sameSiteMode === 'none';
const requiresSsl = !env.DATABASE_URL.includes('localhost') && !env.DATABASE_URL.includes('127.0.0.1');

app.use(
  session({
    store: new PgSession({
      conObject: {
        connectionString: env.DATABASE_URL,
        ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      },
      tableName: 'sessions',
      createTableIfMissing: true,
    }),
    name: 'sid',
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: sameSiteMode,
      maxAge: env.SESSION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000,
    },
  })
);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'paypeople-api', uptime: process.uptime() });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/organizations', organizationsRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/employees', employeesRoutes);
app.use('/api/v1/contracts', requireAuth, requireModule('contracts'), contractsRoutes);
app.use('/api/v1/schedules', requireAuth, requireModule('schedules'), schedulesRoutes);
app.use('/api/v1/attendance', requireAuth, requireModule('attendance'), attendanceRoutes);
app.use('/api/v1/time-off', requireAuth, requireModule('timeoff'), timeoffRoutes);
app.use('/api/v1/time-off-requests', requireAuth, requireModule('timeoff'), timeoffAliasRoutes);
app.use('/api/v1/salary-structures', requireAuth, requireModule('payroll'), payrollConfigRoutes);
app.use('/api/v1/payruns', requireAuth, requireModule('payroll'), payrollRunRoutes);
app.use('/api/v1/payslips', requireAuth, requireModule('payroll'), payslipsRoutes);
app.use('/api/v1/me', meRoutes);
app.use('/api/v1/dashboard', reportsRoutes);
app.use('/api/v1/reports', requireAuth, requireModule('reports'), analyticsRoutes);
app.use('/api/v1/audit-logs', auditRoutes);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1/celebrations', requireAuth, celebrationsRoutes);
app.use('/api/v1/reimbursements', requireAuth, reimbursementsRoutes);
app.use('/api/v1/advances', requireAuth, advancesRoutes);
app.use('/api/v1/documents', documentsRoutes);
app.use('/api/v1/references', referencesRoutes);
app.use('/api/v1/performance', performanceRoutes);
app.use('/api/v1/policies', policiesRoutes);


// Swagger API Documentation - open in development, ADMIN-only in production (A-12).
const swaggerHandler = env.NODE_ENV === 'production'
  ? [requireAuth, requireRole('ADMIN'), swaggerUi.serve, swaggerUi.setup(swaggerDocument)]
  : [swaggerUi.serve, swaggerUi.setup(swaggerDocument)];

app.use('/api-docs', ...swaggerHandler);
app.use('/api/docs', ...swaggerHandler);
app.get('/api/docs.json', (req, res) => res.json(swaggerDocument));
app.get('/api-docs.json', (req, res) => res.json(swaggerDocument));

app.use(notFound);
app.use(errorHandler);

export default app;
