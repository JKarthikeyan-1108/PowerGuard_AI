import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import config from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import logger from './config/logger';
import { setupSwagger } from './config/swagger';
import { metricsMiddleware } from './middleware/metrics';

// Route imports
import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/users/users.routes';
import meterRoutes from './modules/meters/meters.routes';
import alertRoutes from './modules/alerts/alerts.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import transformerRoutes from './modules/transformers/transformers.routes';
import auditRoutes from './modules/audit/audit.routes';
import systemRoutes from './modules/system/system.routes';
import consumerRoutes from './modules/consumers/consumers.routes';
import reportRoutes from './modules/reports/reports.routes';
import monitoringRoutes from './modules/monitoring/monitoring.routes';
import gridRoutes from './modules/grid/grid.routes';
import maintenanceRoutes from './modules/maintenance/maintenance.routes';
import billingRoutes from './modules/billing/billing.routes';
import saasRoutes from './modules/saas/saas.routes';
import copilotRoutes from './modules/copilot/copilot.routes';
import integrationRoutes from './modules/integration/integration.routes';
import incidentsRoutes from './modules/incidents/incidents.routes';
import devicesRoutes from './modules/devices/devices.routes';
import demoRoutes from './modules/demo/demo.routes';
import ingestRoutes from './modules/integration/ingest.routes';

const app = express();

// Reverse proxy (Railway) terminates TLS; trust the first hop for req.ip and Secure cookies
app.set('trust proxy', 1);

// ── Security ─────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Allow inline scripts for dev
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: config.cors.origin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Client-Platform'],
}));

// ── Rate Limiting ────────────────────────────────
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    req.path === '/health' ||
    req.path === '/ingest' ||
    req.ip === '127.0.0.1' ||
    req.ip === '::1' ||
    req.ip === '::ffff:127.0.0.1',
});
app.use('/api/', limiter);

// ── Body Parsing, Cookies & Compression ──────────
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ── Metrics Collection ───────────────────────────────
app.use(metricsMiddleware);

// ── Request Logging ──────────────────────────────────
app.use((req, _res, next) => {
  logger.debug(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent')?.substring(0, 100),
  });
  next();
});

// ── Health Check ─────────────────────────────────
const healthHandler = (_req: express.Request, res: express.Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'powerguard-server',
  });
};
app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// ── API Routes ───────────────────────────────────
setupSwagger(app);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/meters', meterRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/transformers', transformerRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/consumers', consumerRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/grid', gridRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/saas', saasRoutes);
app.use('/api/copilot', copilotRoutes);
app.use('/api/integration', integrationRoutes);
app.use('/api/incidents', incidentsRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/ingest', ingestRoutes);

// ── Error Handling ───────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
