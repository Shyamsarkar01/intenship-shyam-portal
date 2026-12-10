function errorHandler(error, _req, res, _next) {
  if (process.env.NODE_ENV !== "production") console.error(error);

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      success: false,
      message: "Uploaded file exceeds the allowed size",
      errors: null
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: Object.values(error.errors).map((item) => item.message)
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid resource identifier",
      errors: null
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A record with that value already exists",
      errors: null
    });
  }

  res.status(error.statusCode || error.status || 500).json({
    success: false,
    message: error.statusCode || error.status
      ? error.message
      : "An unexpected server error occurred",
    errors: null
  });
}

module.exports = { errorHandler };
