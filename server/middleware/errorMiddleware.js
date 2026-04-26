const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message    = err.message    || 'Internal Server Error';

  // SQL Server error codes
  if (err.number === 2627 || err.number === 2601) {
    // Unique constraint violation
    statusCode = 400;
    message = 'A record with this value already exists';
  }
  if (err.number === 547) {
    // Foreign key violation
    statusCode = 400;
    message = 'Referenced record does not exist';
  }
  if (err.number === 515) {
    // Cannot insert NULL
    statusCode = 400;
    message = 'A required field is missing';
  }
  if (err.number === 8152) {
    // String or binary data would be truncated
    statusCode = 400;
    message = 'Input value is too long';
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') { statusCode = 401; message = 'Invalid token'; }
  if (err.name === 'TokenExpiredError') { statusCode = 401; message = 'Token expired'; }

  if (process.env.NODE_ENV === 'development') {
    console.error('ERROR [' + statusCode + ']:', err.message);
    if (err.number) console.error('SQL Error number:', err.number);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

const notFound = (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
};

module.exports = { errorHandler, notFound };
