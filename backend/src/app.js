const express = require('express');
const cors = require('cors');
const config = require('./config');
const { connectDB } = require('./config/db');
const requestTracker = require('./middleware/requestTracker');
const errorHandler = require('./middleware/errorHandler');
const { authenticate } = require('./middleware/auth');
const healthRoutes = require('./routes/healthRoutes');
const predictRoutes = require('./routes/predictRoutes');
const authRoutes = require('./routes/authRoutes');
const agentRoutes = require('./routes/agentRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const donorRoutes = require('./routes/donorRoutes');

const app = express();

// Security & Parsing Middleware
app.use(cors({
  origin: config.CORS_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id']
}));

app.use(express.json());

app.use(async (req, res, next) => {
  await connectDB();
  next();
});

// Request Traceability
app.use(requestTracker);

// Optional Authentication Context
app.use(authenticate);

// API Routes
app.use('/api', healthRoutes);
app.use('/api/predict', predictRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/donors', donorRoutes);

// 404 Route Handler
app.use((req, res, next) => {
  const err = new Error(`Cannot ${req.method} ${req.originalUrl}`);
  err.statusCode = 404;
  err.code = 'NOT_FOUND';
  next(err);
});

// Centralized Error Handling Middleware
app.use(errorHandler);

module.exports = app;
