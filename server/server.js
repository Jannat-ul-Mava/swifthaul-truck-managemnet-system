// require('dotenv').config({ path: '../.env' });
// const express     = require('express');
// const http        = require('http');
// const cors        = require('cors');
// const helmet      = require('helmet');
// const compression = require('compression');
// const morgan      = require('morgan');
// const rateLimit   = require('express-rate-limit');
// const { connectDB }              = require('./config/db');
// const { initSocket }             = require('./socket/socketManager');
// const { errorHandler, notFound } = require('./middleware/errorMiddleware');

// const app    = express();
// const server = http.createServer(app);

// // Init Socket.io
// initSocket(server);

// // ── Security ──────────────────────────────────────────────────
// app.use(helmet({
//   crossOriginResourcePolicy: { policy: 'cross-origin' },
//   contentSecurityPolicy: false,
// }));

// app.use(cors({
//   origin:       process.env.CLIENT_URL || ['http://127.0.0.1:5500','http://localhost:5500'],
//   credentials:  true,
//   methods:      ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
//   allowedHeaders: ['Content-Type','Authorization'],
// }));

// // ── Rate limiting ─────────────────────────────────────────────
// const globalLimiter = rateLimit({
//   windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000,
//   max:      parseInt(process.env.RATE_LIMIT_MAX)        || 100,
//   message:  { success: false, message: 'Too many requests. Try again later.' },
//   standardHeaders: true,
//   legacyHeaders:   false,
// });
// const authLimiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 15,
//   message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' },
// });

// app.use('/api/', globalLimiter);
// app.use('/api/auth/login',    authLimiter);
// app.use('/api/auth/register', authLimiter);

// // ── General middleware ────────────────────────────────────────
// app.use(compression());
// app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined'));
// app.use(express.json({ limit: '10kb' }));
// app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// // ── Health check ──────────────────────────────────────────────
// app.get('/health', (req, res) => {
//   res.json({ status: 'ok', database: 'SQL Server', timestamp: new Date().toISOString() });
// });

// // ── API Routes ────────────────────────────────────────────────
// app.use('/api/auth',    require('./routes/authRoutes'));
// app.use('/api/drivers', require('./routes/driverRoutes'));
// app.use('/api/loads',   require('./routes/loadRoutes'));
// app.use('/api/quotes',  require('./routes/quoteRoutes'));
// app.use('/api/contact',  require('./routes/contactRoutes'));
// app.use('/api/payments', require('./routes/paymentRoutes'));

// // ── Error handling ────────────────────────────────────────────
// app.use(notFound);
// app.use(errorHandler);

// // ── Start ─────────────────────────────────────────────────────
// const PORT = process.env.PORT || 5000;
// connectDB().then(() => {
//   server.listen(PORT, () => {
//     console.log('');
//     console.log('  SwiftHaul server running');
//     console.log('  Port    : ' + PORT);
//     console.log('  Database: SQL Server');
//     console.log('  Env     : ' + (process.env.NODE_ENV || 'development'));
//     console.log('');
//   });
// }).catch(err => {
//   console.error('Failed to start server:', err.message);
//   process.exit(1);
// });
require('dotenv').config({ path: '../.env' });
const express     = require('express');
const http        = require('http');
const cors        = require('cors');
const helmet      = require('helmet');
const compression = require('compression');
const morgan      = require('morgan');
const rateLimit   = require('express-rate-limit');
const { connectDB }              = require('./config/db');
const { initSocket }             = require('./socket/socketManager');
const { errorHandler, notFound } = require('./middleware/errorMiddleware');

const app    = express();
const server = http.createServer(app);

// Init Socket.io
initSocket(server);

// ── Security ──────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin:       process.env.CLIENT_URL || ['http://127.0.0.1:5500','http://localhost:5500'],
  credentials:  true,
  methods:      ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));

// ── Rate limiting ─────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000,
  max:      parseInt(process.env.RATE_LIMIT_MAX)        || 100,
  message:  { success: false, message: 'Too many requests. Try again later.' },
  standardHeaders: true,
  legacyHeaders:   false,
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'development' ? 100 : 10,
  message: { success: false, message: 'Too many requests. Try again later.' },
  skipSuccessfulRequests: true, // only count failed attempts
});

app.use('/api/', globalLimiter);
app.use('/api/auth/login',    authLimiter);
app.use('/api/auth/register', authLimiter);

// ── General middleware ────────────────────────────────────────
app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined'));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ── Health check ──────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', database: 'SQL Server', timestamp: new Date().toISOString() });
});

// ── API Routes ────────────────────────────────────────────────
app.use('/api/auth',    require('./routes/authRoutes'));
app.use('/api/drivers', require('./routes/driverRoutes'));
app.use('/api/loads',   require('./routes/loadRoutes'));
app.use('/api/quotes',  require('./routes/quoteRoutes'));
app.use('/api/contact',  require('./routes/contactRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));

// ── Error handling ────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  server.listen(PORT, () => {
    console.log('');
    console.log('  SwiftHaul server running');
    console.log('  Port    : ' + PORT);
    console.log('  Database: SQL Server');
    console.log('  Env     : ' + (process.env.NODE_ENV || 'development'));
    console.log('');
  });
}).catch(err => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});