const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { setSchoolContext, requireSchool } = require("../middleware/schoolContext");

// Protect all CCE routes and set school context from JWT
router.use(verifyToken, setSchoolContext, requireSchool);

// ================= GET STUDENT FOR CCE ENTRY =================
router.get("/student-info", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      console.error("❌ Database not initialized");
      return res.status(500).json({
        success: false,
        error: "Database not initialized"
      });
    }

    const { std, exam_no, roll_no } = req.query;

    // Support both exam_no and roll_no parameter names
    const rollNumber = exam_no || roll_no;

    console.log(`📥 CCE Entry - Student Info API called - std: "${std}", roll: "${rollNumber}"`);

    if (!std || !rollNumber) {
      return res.status(400).json({
        success: false,
        error: "std and exam_no (or roll_no) are required"
      });
    }

    // Convert to integers
    const eyatta = parseInt(std, 10);
    const examNo = parseInt(rollNumber, 10);

    if (isNaN(eyatta) || isNaN(examNo)) {
      console.error(`❌ Invalid parameters - std: "${std}", roll: "${rollNumber}"`);
      return res.status(400).json({
        success: false,
        error: "std and exam_no must be valid numbers"
      });
    }

    console.log(`🔍 Querying database: eyatta=${eyatta}, exam_no=${examNo}`);

    // Query the database (scoped to school)
    const school_udise = req.school_udise;
    const [rows] = await db.query(
      `SELECT id, exam_no, student_name, eyatta, division, photo 
       FROM students 
       WHERE eyatta = ? AND exam_no = ? AND school_udise = ?
       LIMIT 1`,
      [eyatta, examNo, school_udise]
    );

    console.log(`📊 Query result: ${rows.length} student(s) found`);

    if (rows.length > 0) {
      const student = rows[0];
      console.log(`✅ Student found: ${student.student_name} (ID: ${student.id})`);

      return res.json({
        success: true,
        student: {
          id: student.id,
          exam_no: student.exam_no,
          student_name: student.student_name,
          eyatta: student.eyatta,
          division: student.division,
          photo: student.photo,
          photo_url: student.photo ? `/uploads/students/${student.photo}` : null
        }
      });
    } else {
      // Debug: Check if any students exist with this eyatta
      const [checkRows] = await db.query(
        `SELECT COUNT(*) as count, 
                MIN(exam_no) as min_exam, 
                MAX(exam_no) as max_exam 
         FROM students 
         WHERE eyatta = ? AND school_udise = ?`,
        [eyatta, school_udise]
      );

      console.log(`📊 Debug - Students with eyatta ${eyatta}: ${checkRows[0].count} total, exam_no range: ${checkRows[0].min_exam || 'N/A'} - ${checkRows[0].max_exam || 'N/A'}`);

      return res.json({
        success: false,
        error: "Student not found",
        debug: {
          searched_eyatta: eyatta,
          searched_exam_no: examNo,
          total_students_in_eyatta: checkRows[0].count,
          exam_no_range: checkRows[0].min_exam && checkRows[0].max_exam
            ? `${checkRows[0].min_exam} - ${checkRows[0].max_exam}`
            : 'N/A'
        }
      });
    }

  } catch (err) {
    console.error("❌ CCE Entry - Student Info API Error:", err);
    console.error("Error stack:", err.stack);
    return res.status(500).json({
      success: false,
      error: err.message || "Internal server error"
    });
  }
});

// ================= GET CCE MARKS =================
router.get("/", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { exam_no, std, subject, term } = req.query;
    const school_udise = req.school_udise;

    if (!exam_no || !std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "exam_no, std, subject, and term are required"
      });
    }

    console.log(`📥 Fetching CCE marks: Exam No ${exam_no}, Std ${std}, Subject ${subject}, Term ${term}`);

    const [rows] = await db.query(
      `SELECT * FROM cce_marks WHERE exam_no = ? AND std = ? AND subject = ? AND term = ? AND school_udise = ?`,
      [exam_no, std, subject, term, school_udise]
    );

    if (rows.length > 0) {
      console.log("✅ Marks found:", rows[0]);
      res.json({
        success: true,
        marks: rows[0]
      });
    } else {
      console.log("ℹ️ No marks found");
      res.json({
        success: false,
        message: "No marks found"
      });
    }

  } catch (err) {
    console.error("❌ Error fetching CCE marks:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SAVE CCE MARKS =================
router.post("/save", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const {
      exam_no, std, subject, term,
      a1, a2, a3, a4, a5, a6, a7, a8,
      formative_total, written, practical, oral,
      summative_total, grand_total
    } = req.body;

    console.log(`💾 Saving CCE marks: Exam No ${exam_no}, Std ${std}, Subject ${subject}, Term ${term}`);

    const school_udise = req.school_udise;

    // Check if record exists (scoped to school)
    const [existing] = await db.query(
      `SELECT * FROM cce_marks WHERE exam_no = ? AND std = ? AND subject = ? AND term = ? AND school_udise = ?`,
      [exam_no, std, subject, term, school_udise]
    );

    if (existing.length > 0) {
      // UPDATE existing record
      await db.query(`
        UPDATE cce_marks SET
          a1 = ?, a2 = ?, a3 = ?, a4 = ?, a5 = ?, a6 = ?, a7 = ?, a8 = ?,
          formative_total = ?,
          written = ?, practical = ?, oral = ?,
          summative_total = ?,
          grand_total = ?
        WHERE exam_no = ? AND std = ? AND subject = ? AND term = ? AND school_udise = ?
      `, [
        a1, a2, a3, a4, a5, a6, a7, a8,
        formative_total,
        written, practical, oral,
        summative_total,
        grand_total,
        exam_no, std, subject, term, school_udise
      ]);

      console.log("✅ CCE marks updated successfully");

      res.json({
        success: true,
        message: "Marks updated successfully",
        action: "updated"
      });

    } else {
      // INSERT new record
      await db.query(`
        INSERT INTO cce_marks 
          (exam_no, std, subject, term, school_udise,
           a1, a2, a3, a4, a5, a6, a7, a8, 
           formative_total, 
           written, practical, oral, 
           summative_total, 
           grand_total)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        exam_no, std, subject, term, school_udise,
        a1, a2, a3, a4, a5, a6, a7, a8,
        formative_total,
        written, practical, oral,
        summative_total,
        grand_total
      ]);

      console.log("✅ CCE marks inserted successfully");

      res.json({
        success: true,
        message: "Marks saved successfully",
        action: "inserted"
      });
    }

  } catch (err) {
    console.error("❌ Error saving CCE marks:", err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

// ================= GET ALL MARKS FOR A STUDENT =================
router.get("/student/:exam_no", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { exam_no } = req.params;
    const { std, term } = req.query;
    const school_udise = req.school_udise;

    console.log(`📥 Fetching all marks for Exam No ${exam_no}`);

    let query = `SELECT * FROM cce_marks WHERE exam_no = ? AND school_udise = ?`;
    const params = [exam_no, school_udise];

    if (std) {
      query += ` AND std = ?`;
      params.push(std);
    }

    if (term) {
      query += ` AND term = ?`;
      params.push(term);
    }

    query += ` ORDER BY subject`;

    const [rows] = await db.query(query, params);

    console.log(`✅ Found ${rows.length} mark records`);

    res.json({
      success: true,
      marks: rows
    });

  } catch (err) {
    console.error("❌ Error fetching student marks:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= DELETE CCE MARKS =================
router.delete("/", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { exam_no, std, subject, term } = req.query;

    if (!exam_no || !std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "exam_no, std, subject, and term are required"
      });
    }

    console.log(`🗑️ Deleting CCE marks: Exam No ${exam_no}, Std ${std}, Subject ${subject}, Term ${term}`);

    await db.query(
      `DELETE FROM cce_marks WHERE exam_no = ? AND std = ? AND subject = ? AND term = ? AND school_udise = ?`,
      [exam_no, std, subject, term, req.school_udise]
    );

    console.log("✅ CCE marks deleted successfully");

    res.json({
      success: true,
      message: "Marks deleted successfully"
    });

  } catch (err) {
    console.error("❌ Error deleting CCE marks:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= GET ALL MARKS BY CLASS/SUBJECT/TERM =================
router.get("/marks-by-class", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { std, subject, term } = req.query;
    const school_udise = req.school_udise;

    if (!std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "std, subject, and term are required"
      });
    }

    console.log(`📥 Fetching all marks for: Std ${std}, Subject ${subject}, Term ${term}`);

    // Join with students table to get student names and gender
    const [rows] = await db.query(
      `SELECT 
        c.*,
        s.student_name,
        s.gender
      FROM cce_marks c
      INNER JOIN students s ON c.exam_no = s.exam_no AND c.std = s.eyatta
      WHERE c.std = ? AND c.subject = ? AND c.term = ? AND c.school_udise = ? AND s.school_udise = ?
      ORDER BY c.exam_no ASC`,
      [std, subject, term, school_udise, school_udise]
    );

    console.log(`✅ Found ${rows.length} records`);

    res.json({
      success: true,
      count: rows.length,
      marks: rows
    });

  } catch (err) {
    console.error("❌ Error fetching marks by class:", err);
    res.status(500).json({ 
      success: false, 
      error: err.message 
    });
  }
});


module.exports = router;
