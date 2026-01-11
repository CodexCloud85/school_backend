const express = require("express");
const cors = require("cors");
const path = require("path");
const { getDbConnection, getCurrentConnection } = require('./db');
const { verifyToken } = require('./middleware/authMiddleware');
const { setSchoolContext, requireSchool } = require('./middleware/schoolContext');

const app = express();

// ================= MIDDLEWARE =================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

console.log("🚀 Server starting...");

// ================= SERVE STATIC FILES (UPLOADS) =================
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ================= MIDDLEWARE: Attach DB to Request =================
app.use(async (req, res, next) => {
  try {
    const db = getCurrentConnection();
    if (db) {
      req.db = db;
      req.app.locals.db = db;
    }
    next();
  } catch (err) {
    console.error("Middleware DB error:", err);
    next(err);
  }
});

// ================= API ROUTES =================
// Public routes: auth and registration
app.use("/api/auth", require("./routes/auth"));
app.use("/api/register", require("./routes/register"));

// Debug route: report current DB and simple table counts
app.use("/api/debug", require("./routes/debug"));

// ================= DATABASE SWITCH ROUTE (PUBLIC) =================
// Allow switching academic year without authentication (used by the UI before login)
// Handle CORS preflight for this public endpoint so verifyToken isn't invoked on OPTIONS
app.options('/api/switch-database', (req, res) => res.sendStatus(200));
app.post("/api/switch-database", async (req, res) => {
  const { year } = req.body;

  console.log(`📥 Received switch request for year: ${year}`);

  if (!year) {
    return res.status(400).json({ error: "Year is required" });
  }

  if (!/^\d{4}-\d{2,4}$/.test(year)) {
    return res.status(400).json({ 
      error: "Invalid year format. Use YYYY-YY or YYYY-YYYY" 
    });
  }

  try {
    console.log(`🔄 Switching to database for year: ${year}...`);
    const db = await getDbConnection(year);

    app.locals.db = db;
    app.locals.academicYear = year;

    const dbName = `school_cce_${year.replace(/-/g, "_")}`;
    app.locals.currentDatabase = dbName;
    console.log(`✅ Successfully switched to Academic Year: ${year}`);
    console.log(`📊 Database: ${dbName}`);

    res.json({
      success: true,
      message: `Database ready for ${year}`,
      year: year,
      dbName: dbName
    });

  } catch (err) {
    console.error("❌ DB Switch Error:", err);
    res.status(500).json({ 
      error: "Database switch failed",
      details: err.message 
    });
  }
});

// Protected API routes - require authentication and set school context
app.use("/api/students", verifyToken, setSchoolContext, require("./routes/students"));
app.use("/api/cce", verifyToken, setSchoolContext, require("./routes/cce"));
app.use("/api/attendance", verifyToken, setSchoolContext, require("./routes/attendance"));
app.use("/api/shala-mahiti", verifyToken, setSchoolContext, require("./routes/shala-mahiti"));
app.use("/api/varnanatmak", verifyToken, setSchoolContext, require("./routes/varnanatmak"));
app.use("/api/marks", verifyToken, setSchoolContext, require("./routes/marks"));
app.use("/api/nikalpatrak", verifyToken, setSchoolContext, require("./routes/nikalpatrak"));
app.use("/api", verifyToken, setSchoolContext, require("./routes/report_card"));
app.use("/api/weightage", verifyToken, setSchoolContext, requireSchool, require("./routes/weightage"));


// ================= GET CURRENT DATABASE INFO =================
app.get("/api/current-database", (req, res) => {
  res.json({
    success: true,
    year: app.locals.academicYear || "Not set",
    dbName: app.locals.academicYear 
      ? `school_cce_${app.locals.academicYear.replace(/-/g, "_")}`
      : "Not set",
    isConnected: !!app.locals.db
  });
});

// ================= HEALTH CHECK =================
app.get("/api/health", async (req, res) => {
  try {
    const db = getCurrentConnection();
    if (db) {
      await db.query('SELECT 1');
      res.json({
        status: "healthy",
        database: "connected",
        academicYear: app.locals.academicYear || "Not set",
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(503).json({
        status: "unhealthy",
        database: "not connected",
        message: "Please select an academic year"
      });
    }
  } catch (err) {
    res.status(503).json({
      status: "unhealthy",
      error: err.message
    });
  }
});

// ================= ROOT ROUTE =================
app.get("/", (req, res) => {
  res.json({
    message: "ZP School CMS Backend API",
    version: "1.0.0",
    status: "running",
    currentYear: app.locals.academicYear || "Not set",
    endpoints: {
      health: "/api/health",
      currentDatabase: "/api/current-database",
      switchDatabase: "POST /api/switch-database",
      students: "/api/students",
      attendance: "/api/attendance"
    }
  });
});



// ================= ERROR HANDLING MIDDLEWARE =================
app.use((err, req, res, next) => {
  console.error("❌ Error:", err);
  res.status(500).json({
    error: "Internal server error",
    message: err.message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ================= 404 HANDLER =================
app.use((req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
    method: req.method
  });
});

// ================= GRACEFUL SHUTDOWN =================
const gracefulShutdown = async (signal) => {
  console.log(`\n${signal} signal received: closing HTTP server gracefully`);
  
  try {
    if (app.locals.db) {
      console.log("Closing database connections...");
      await app.locals.db.end();
      console.log("✅ Database connections closed");
    }
    
    console.log("✅ Server shutdown complete");
    process.exit(0);
  } catch (err) {
    console.error("❌ Error during shutdown:", err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ================= START SERVER WITH DATABASE INITIALIZATION =================
async function startServer() {
  try {
    const PORT = process.env.PORT || 5000;
    
    // ✅ Initialize database BEFORE starting server
    const defaultYear = "2025-26";
    console.log("========================================");
    console.log("   ZP SCHOOL CMS BACKEND API");
    console.log("========================================");
    console.log(`📘 Initializing database for: ${defaultYear}`);
    
    const db = await getDbConnection(defaultYear);
    app.locals.db = db;
    app.locals.academicYear = defaultYear;
    
    const dbName = `school_cce_${defaultYear.replace(/-/g, "_")}`;
    app.locals.currentDatabase = dbName;
    console.log(`✅ Database ready: ${dbName}`);
    console.log("========================================");
    
    // ✅ Start server after database is ready
    const server = app.listen(PORT, () => {
      console.log(`✅ Server running on port ${PORT}`);
      console.log(`🌐 http://localhost:${PORT}`);
      console.log(`👤 Test: http://localhost:${PORT}/api/students/by-roll?std=1&exam_no=1`);
      console.log("========================================");
    });

    // Handle server errors
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use`);
        console.log("💡 Try running: lsof -ti:5000 | xargs kill -9");
      } else {
        console.error("❌ Server error:", err);
      }
      process.exit(1);
    });
    
  } catch (err) {
    console.error("❌ Failed to start server:", err);
    process.exit(1);
  }
}

// ✅ Start the server
startServer();

module.exports = app;
