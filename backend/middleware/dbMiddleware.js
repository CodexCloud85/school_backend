module.exports = async function dbMiddleware(req, res, next) {
  if (!global.db) {
    return res.status(500).json({
      error: "Academic year not selected"
    });
  }

  req.db = global.db;
  req.academicYear = global.academicYear;
  next();
};
