// routes/marks.js
const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { setSchoolContext, requireSchool } = require("../middleware/schoolContext");

// Protect all marks routes and set school context from JWT
router.use(verifyToken, setSchoolContext, requireSchool);

/**
 * GET /api/marks/student
 * Query: ?std=1&roll_no=5&term=first
 *
 * Uses the normalized `cce_marks` table (one row per subject) and returns
 * data in the exact shape expected by `RegisterPage3.jsx`.
 */
router.get("/student", async (req, res) => {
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

    console.log(`🔍 Fetching marks from cce_marks: std=${eyatta}, exam_no=${rollNumber}, term=${term}, school=${req.school_udise}`);

    // Fetch all subject rows for this student + term from normalized table, scoped to school
    const [rows] = await db.query(
      `SELECT * 
       FROM cce_marks 
       WHERE std = ? AND exam_no = ? AND term = ? AND school_udise = ?
       ORDER BY id`,
      [eyatta, rollNumber, term, req.school_udise]
    );

    console.log("🔎 Raw cce_marks rows:", rows);

    if (rows.length === 0) {
      return res.json({
        success: false,
        message: "No marks data found for this student and term",
        marks: [],
      });
    }

    // Helper: normalize DB subject labels (Marathi / English) to internal keys
    const normalizeSubjectKey = (subjectLabel) => {
      if (!subjectLabel) return null;
      const s = String(subjectLabel).trim();

      const map = {
        "मराठी": "marathi",
        "इंग्रजी": "english",
        "गणित": "maths",
        "परिसर अभ्यास": "evs",
        "कला": "art",
        "कार्यअनुभव": "work_exp",
        "शा. शिक्षण": "phy_health",

        // Fallback English labels if ever used in DB
        Marathi: "marathi",
        English: "english",
        Maths: "maths",
        Math: "maths",
        EVS: "evs",
        Art: "art",
        "Work Experience": "work_exp",
        "Work Exp": "work_exp",
        "Physical Education": "phy_health",
      };

      return map[s] || null;
    };

    // Build a quick lookup map: normalizedKey -> row
    const rowByKey = {};
    rows.forEach((row) => {
      const key = normalizeSubjectKey(row.subject);
      if (key) {
        rowByKey[key] = row;
      }
    });

    // Ensure we return an entry for every subject RegisterPage3 expects
    const subjectOrder = ["marathi", "english", "maths", "evs", "art", "work_exp", "phy_health"];

    const marksArray = subjectOrder.map((subjectKey) => {
      const row = rowByKey[subjectKey];

      if (!row) {
        // No data for this subject – frontend still expects an object
        return {
          subject: subjectKey,
          fa_1: null,
          fa_2: null,
          fa_3: null,
          fa_4: null,
          fa_5: null,
          fa_6: null,
          fa_7: null,
          fa_8: null,
          fa_total: null,
          sa_oral: null,
          sa_practical: null,
          sa_written: null,
          sa_total: null,
          total_marks: null,
          percentage: null,
        };
      }

      // Map normalized columns to the structure RegisterPage3 expects
      const formativeTotal = row.formative_total || 0;
      const summativeTotal = row.summative_total || 0;
      const grandTotal = row.grand_total || formativeTotal + summativeTotal;

      return {
        subject: subjectKey,
        fa_1: row.a1,
        fa_2: row.a2,
        fa_3: row.a3,
        fa_4: row.a4,
        fa_5: row.a5,
        fa_6: row.a6,
        fa_7: row.a7,
        fa_8: row.a8,
        fa_total: formativeTotal,
        sa_oral: row.oral,
        sa_practical: row.practical,
        sa_written: row.written,
        sa_total: summativeTotal,
        total_marks: grandTotal,
        // Each subject is out of 100, so percentage == grand_total
        percentage: grandTotal,
      };
    });

    console.log("📤 Sending mapped marks array:", marksArray);

    res.json({
      success: true,
      count: marksArray.length,
      marks: marksArray,
    });
  } catch (err) {
    console.error("❌ Error fetching marks:", err);
    res.status(500).json({
      success: false,
      error: err.message,
      stack: err.stack,
    });
  }
});

/**
 * GET /api/marks/student-info
 * Query: ?std=1&roll_no=5
 * Returns student info including photo for register page 3.
 */
router.get("/student-info", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not initialized",
      });
    }

    const { std, roll_no } = req.query;

    if (!std || !roll_no) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no are required",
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

    console.log(`🔍 Fetching student info: std=${eyatta}, roll_no=${rollNumber}`);

    // Get school name from shala_mahiti for this school_udise
    const [schoolInfo] = await db.query("SELECT school_name FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);
    const schoolName = schoolInfo.length > 0 ? schoolInfo[0].school_name : "जिल्हा परिषद प्राथमिक शाळा";

    const [rows] = await db.query(
      `SELECT 
        id,
        student_name,
        exam_no,
        eyatta,
        division,
        register_no,
        photo,
        gender,
        school_udise
      FROM students
      WHERE eyatta = ? AND exam_no = ? AND school_udise = ?
      LIMIT 1`,
      [eyatta, rollNumber, req.school_udise]
    );

    if (rows.length > 0) {
      const student = rows[0];
      console.log(`✅ Student found: ${student.student_name}, photo: ${student.photo || 'none'}`);

      res.json({
        success: true,
        student: {
          id: student.id,
          name: student.student_name,
          exam_no: student.exam_no,
          std: student.eyatta,
          division: student.division,
          register_no: student.register_no,
          photo: student.photo,
          gender: student.gender,
          school_name: schoolName,
        },
      });
    } else {
      console.log(`❌ Student not found`);
      res.json({
        success: false,
        error: "Student not found",
      });
    }
  } catch (err) {
    console.error("❌ Error fetching student info:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

module.exports = router;
