const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { verifyToken, JWT_SECRET } = require("../middleware/authMiddleware");

/**
 * POST /api/auth/register
 * Register a new school/user with UDISE code
 */
router.post("/register", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not connected",
      });
    }

    const {
      udise_code,
      username,
      email,
      password,
      full_name,
      school_name,
      role,
      phone,
      district,
      block,
      state,
    } = req.body;

    // Validation
    if (!udise_code || !username || !email || !password || !full_name || !school_name) {
      return res.status(400).json({
        success: false,
        error: "कृपया सर्व आवश्यक माहिती भरा (All required fields must be filled)",
      });
    }

    // Validate UDISE code format (11 digits)
    if (!/^\d{11}$/.test(udise_code)) {
      return res.status(400).json({
        success: false,
        error: "UDISE कोड 11 अंकी असावा (UDISE code must be 11 digits)",
      });
    }

    // Check if UDISE code already registered
    const [existingSchool] = await db.query(
      "SELECT id FROM users WHERE school_udise = ?",
      [udise_code]
    );

    if (existingSchool.length > 0) {
      return res.status(400).json({
        success: false,
        error: "या UDISE कोडसह शाळा आधीपासून नोंदणीकृत आहे (School with this UDISE code already registered)",
      });
    }

    // Check if username or email already exists
    const [existingUser] = await db.query(
      "SELECT id FROM users WHERE username = ? OR email = ?",
      [username, email]
    );

    if (existingUser.length > 0) {
      return res.status(400).json({
        success: false,
        error: "वापरकर्ता नाव किंवा ईमेल आधीपासून अस्तित्वात आहे (Username or email already exists)",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert user
    const [result] = await db.query(
      `INSERT INTO users 
       (school_udise, username, email, password, full_name, school_name, role, phone, district, block, state) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        udise_code,
        username,
        email,
        hashedPassword,
        full_name,
        school_name,
        role || "teacher",
        phone || null,
        district || null,
        block || null,
        state || null,
      ]
    );

    // Add to schools table
    await db.query(
      `INSERT INTO schools (udise_code, school_name, district, block, state, phone, email) 
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
         school_name = VALUES(school_name), 
         phone = VALUES(phone),
         email = VALUES(email),
         updated_at = NOW()`,
      [udise_code, school_name, district, block, state, phone, email]
    );

    // Initialize shala_mahiti for this school
    await db.query(
      `INSERT INTO shala_mahiti (school_udise, shala_name, shala_name_english) 
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE updated_at = NOW()`,
      [udise_code, school_name, school_name]
    );

    console.log(`✅ New school registered: ${school_name} (UDISE: ${udise_code})`);

    res.json({
      success: true,
      message: "नोंदणी यशस्वी! तुम्ही आता लॉगिन करू शकता (Registration successful! You can now login)",
      userId: result.insertId,
      udise_code: udise_code,
    });
  } catch (err) {
    console.error("❌ Error in registration:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * POST /api/auth/login
 * Login with UDISE code or username
 */
router.post("/login", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not connected",
      });
    }

    const { login, password } = req.body;

    if (!login || !password) {
      return res.status(400).json({
        success: false,
        error: "लॉगिन आणि पासवर्ड आवश्यक आहे (Login and password required)",
      });
    }

    // Find user by username OR UDISE code
    const [users] = await db.query(
      "SELECT * FROM users WHERE (username = ? OR school_udise = ?) AND is_active = TRUE",
      [login, login]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        error: "अवैध लॉगिन माहिती (Invalid login credentials)",
      });
    }

    const user = users[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        error: "अवैध पासवर्ड (Invalid password)",
      });
    }

    // Generate JWT token with school info
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        udise_code: user.school_udise,
        email: user.email,
        role: user.role,
        full_name: user.full_name,
        school_name: user.school_name,
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Update last login
    await db.query("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]);

    console.log(`✅ User logged in: ${user.username} (School: ${user.school_udise})`);

    res.json({
      success: true,
      message: "लॉगिन यशस्वी (Login successful)",
      token: token,
      user: {
        id: user.id,
        username: user.username,
        udise_code: user.school_udise,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        school_name: user.school_name,
        district: user.district,
        block: user.block,
      },
    });
  } catch (err) {
    console.error("❌ Error in login:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get("/me", verifyToken, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const [users] = await db.query(
      `SELECT id, username, school_udise, email, full_name, role, school_name, 
              phone, district, block, state, created_at, last_login 
       FROM users WHERE id = ?`,
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    res.json({
      success: true,
      user: users[0],
    });
  } catch (err) {
    console.error("❌ Error fetching user info:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * POST /api/auth/logout
 */
router.post("/logout", verifyToken, (req, res) => {
  console.log(`👋 User logged out: ${req.user.username} (School: ${req.user.udise_code})`);
  
  res.json({
    success: true,
    message: "लॉगआउट यशस्वी (Logout successful)",
  });
});

module.exports = router;
