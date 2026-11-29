const app = require('./app');
const config = require('./config');
const { connectDB } = require('./config/db');

const startServer = async () => {
  // Connect to MongoDB (non-blocking graceful fallback)
  await connectDB();

  app.listen(config.PORT, () => {
    console.log(`[LifeLink AI Backend] Server running on port ${config.PORT} (env: ${config.NODE_ENV})`);
    console.log(`[LifeLink AI Backend] ML Service target: ${config.ML_SERVICE_URL}`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
