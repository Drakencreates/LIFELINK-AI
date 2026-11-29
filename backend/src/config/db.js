const mongoose = require('mongoose');
const config = require('./index');

let isConnected = false;
let connectionPromise = null;
let mockConnected = null;

const setMockConnected = (val) => {
  mockConnected = val;
};

const connectDB = async () => {
  if (isConnected && mongoose.connection.readyState === 1) return;
  if (connectionPromise) return connectionPromise;

  connectionPromise = mongoose.connect(config.MONGODB_URI, {
    serverSelectionTimeoutMS: 2000
  })
    .then((conn) => {
    isConnected = true;
    console.log(`[MongoDB] Connected: ${conn.connection.host}`);
    })
    .catch((err) => {
    isConnected = false;
    console.warn(`[MongoDB] Warning: Could not connect to MongoDB (${err.message}). Running in degraded mode without persistence.`);
    })
    .finally(() => {
      connectionPromise = null;
    });

  return connectionPromise;
};

const getDBStatus = () => {
  if (mockConnected !== null) {
    return {
      connected: mockConnected,
      readyState: mockConnected ? 1 : 0
    };
  }
  return {
    connected: isConnected && mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState
  };
};

module.exports = {
  connectDB,
  getDBStatus,
  setMockConnected
};
