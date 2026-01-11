// routes/register.js
const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { setSchoolContext, requireSchool } = require("../middleware/schoolContext");

// Protect register routes and set school context
router.use(verifyToken, setSchoolContext, requireSchool);

/**
 * GET /api/register/students
 * Query: ?std=1
 * Returns all students for register index page with DOB and age calculation.
 */
router.get("/students", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not initialized",
      });
    }

    const { std } = req.query;

    if (!std) {
      return res.status(400).json({
        success: false,
        error: "std is required",
      });
    }

    const eyatta = parseInt(std, 10);

    if (isNaN(eyatta)) {
      return res.status(400).json({
        success: false,
        error: "std must be a valid number",
      });
    }

    const school_udise = req.school_udise;
    console.log(`🔍 Fetching students for register index: std=${eyatta}, school_udise=${school_udise}`);

    const [rows] = await db.query(
      `SELECT 
        id,
        student_name,
        exam_no,
        eyatta,
        dob,
        gender,
        division
      FROM students
      WHERE eyatta = ? AND school_udise = ?
      ORDER BY exam_no ASC`,
      [eyatta, school_udise]
    );

    console.log(`✅ Found ${rows.length} students for register index`);

    res.json({
      success: true,
      count: rows.length,
      students: rows,
    });
  } catch (err) {
    console.error("❌ Error fetching register students:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

router.get("/marks", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not initialized",
      });
    }

    const { std, roll_no, term } = req.query;

    if (!std || !roll_no || !term) {
      return res.status(400).json({
        success: false,
        error: "std, roll_no and term are required",
      });
    }

    const eyatta = parseInt(std, 10);
    const rollNumber = parseInt(roll_no, 10);

    if (isNaN(eyatta) || isNaN(rollNumber)) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no must be valid numbers",
      });
    }

    console.log(`🔍 Fetching marks: std=${eyatta}, roll_no=${rollNumber}, term=${term}`);

    // Fetch marks from your marks table
    // Adjust table name and fields based on your schema
    const [rows] = await db.query(
      `SELECT * FROM student_marks
       WHERE std = ? AND roll_no = ? AND term = ?
       LIMIT 1`,
      [eyatta, rollNumber, term]
    );

    if (rows.length > 0) {
      console.log(`✅ Marks found for student`);
      res.json({
        success: true,
        marks: rows[0],
      });
    } else {
      console.log(`⚠️ No marks found`);
      res.json({
        success: false,
        message: "No marks data found",
      });
    }
  } catch (err) {
    console.error("❌ Error fetching marks:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

module.exports = router;
