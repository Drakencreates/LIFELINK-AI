const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const requestId = req.requestId || 'unknown';

  const errorResponse = {
    error: {
      code: err.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_FAILED'),
      message: err.message || 'An unexpected error occurred processing your request',
      request_id: requestId
    }
  };

  if (err.details) {
    errorResponse.error.details = err.details;
  }

  // Structured error logging (hides sensitive internal stack trace from client)
  console.error(`[Express] [${requestId}] Error (${statusCode}): ${err.message}`, err.stack);

  res.status(statusCode).json(errorResponse);
};

module.exports = errorHandler;
