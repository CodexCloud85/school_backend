/**
 * Middleware to automatically filter queries by school_udise
 * Extracts school from JWT token and sets in request
 */
const setSchoolContext = (req, res, next) => {
  // Get school from authenticated user
  if (req.user && req.user.udise_code) {
    req.school_udise = req.user.udise_code;
    req.school_name = req.user.school_name;
  }
  
  next();
};

/**
 * Middleware to ensure school_udise is present in request
 */
const requireSchool = (req, res, next) => {
  if (!req.school_udise) {
    return res.status(403).json({
      success: false,
      error: "शाळा माहिती उपलब्ध नाही (School information not available)",
    });
  }
  
  next();
};

module.exports = { setSchoolContext, requireSchool };
