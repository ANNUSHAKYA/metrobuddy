const express = require('express');
const cors = require('cors');
const http = require('http');

const { validateEnv, getAllowedOrigins, isProduction, getNodeEnv } = require('./config/env');

// Validate environment variables before initializing services or accepting traffic
let startupConfig;
try {
  startupConfig = validateEnv();
} catch (err) {
  process.exit(1);
}

const supabase = require('./supabaseClient');
const { initSocket } = require('./socket');
const authRoutes = require('./routes/auth');
const journeyRoutes = require('./routes/journeys');
const connectionRoutes = require('./routes/connections');
const chatRoutes = require('./routes/chat');
const journeyModeRoutes = require('./routes/journeyMode');
const profileRoutes = require('./routes/profile');
const notificationRoutes = require('./routes/notifications');
const callRoutes = require('./routes/calls');
const analyticsRoutes = require('./routes/analytics');
const betaRoutes = require('./routes/beta');
const { errorMonitoringService } = require('./services/errorMonitoringService');

const app = express();
const server = http.createServer(app);

// Trust Railway / reverse proxy X-Forwarded-* headers for accurate req.ip & rate limiting
app.set('trust proxy', 1);

// Initialize Socket.IO server
const io = initSocket(server);

// ─── Safe Production Request Logging (No secrets/tokens/bodies) ───
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    // Skip noisy health check logs unless unhealthy
    if (req.path === '/health' && res.statusCode < 400) return;
    const durationMs = Date.now() - start;
    console.log(`[HTTP] ${req.method} ${req.path} ${res.statusCode} ${durationMs}ms`);
  });
  next();
});

// ─── Security Headers Middleware ─────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (isProduction()) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// ─── Configurable CORS Middleware ────────────────────────────────
const allowedOrigins = getAllowedOrigins();
const allowedHeaders = isProduction()
  ? ['Content-Type', 'Authorization', 'x-auth-token']
  : ['Content-Type', 'Authorization', 'x-auth-token', 'x-user-id', 'ngrok-skip-browser-warning'];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no Origin header (native Android/iOS apps, curl, healthchecks)
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── API Routes ──────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/journeys', journeyRoutes);
app.use('/api/connections', connectionRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/journey-mode', journeyModeRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/beta', betaRoutes);

// ─── Healthcheck Endpoint ────────────────────────────────────────
app.get('/health', async (req, res) => {
  let dbStatus = 'unconfigured';
  if (supabase) {
    try {
      const { error } = await supabase.from('metro_stations').select('id').limit(1);
      dbStatus = error ? 'degraded' : 'connected';
    } catch {
      dbStatus = 'degraded';
    }
  }

  res.status(200).json({
    status: 'ok',
    database: dbStatus,
    version: '0.1.0-beta',
    environment: getNodeEnv(),
    otpProvider: startupConfig.otpProvider,
    uptime: Math.floor(process.uptime()),
    realTime: true,
    activeSockets: io?.engine?.clientsCount || 0,
    time: new Date().toISOString(),
  });
});

// ─── Centralized Production Error Handler ────────────────────────
app.use((err, req, res, next) => {
  console.error(`❌ [Unhandled Error] ${req.method} ${req.path}:`, err.message || err);
  errorMonitoringService.captureError('UNKNOWN_ERROR', err, {
    url: req.path,
    method: req.method,
  });

  const status = err.status || err.statusCode || 500;
  const message = isProduction() && status === 500
    ? 'An unexpected error occurred. Please try again later.'
    : err.message || 'Internal Server Error';

  res.status(status).json({ error: message });
});

const PORT = Number(process.env.PORT) || 5001;
const HOST = '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(
    `🚀 Metro Buddy Server listening on http://${HOST}:${PORT} [${getNodeEnv()}] (OTP: ${startupConfig.otpProvider})`
  );
});

// ─── Graceful Shutdown ───────────────────────────────────────────
let isShuttingDown = false;
const handleShutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n🛑 [Server] Received ${signal}. Gracefully closing HTTP & WebSocket server...`);

  try {
    if (io) io.close();
  } catch (_) {}

  server.close(() => {
    console.log('✅ [Server] Closed all connections. Exiting process.');
    process.exit(0);
  });

  setTimeout(() => {
    console.error('⚠️ [Server] Forcefully terminating after timeout');
    process.exit(1);
  }, 10000).unref();
};

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = { app, server };
