const express = require("express");
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { setSchoolContext, requireSchool } = require('../middleware/schoolContext');

// Protect routes and set school context (ensure req.school_udise is available)
router.use(verifyToken, setSchoolContext, requireSchool);

// Helper months order
const months = ["jun", "jul", "aug", "sep", "oct", "nov", "decm", "jan", "feb", "mar", "apr", "may"];

// ================= GET ATTENDANCE DATA =================
router.get("/", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const std = req.query.std;
    if (!std) return res.status(400).json({ error: "Standard (std) is required" });

    const academicYear = req.query.year || req.headers['x-academic-year'] || req.app.locals.academicYear || "2025-26";
    const school_udise = req.school_udise;

    console.log(`📥 Fetching attendance for Std ${std}, Year ${academicYear}, School ${school_udise}`);

    // 1) Get year days for this school/std/year (read monthly columns)
    const [ydRows] = await db.query(
      `SELECT jun, jul, aug, sep, oct, nov, decm, jan, feb, mar, apr, may FROM attendance_year_days WHERE academic_year = ? AND std = ? AND school_udise = ?`,
      [academicYear, std, school_udise]
    );

    const year_days = ydRows.length ? {
      jun: ydRows[0].jun || 0,
      jul: ydRows[0].jul || 0,
      aug: ydRows[0].aug || 0,
      sep: ydRows[0].sep || 0,
      oct: ydRows[0].oct || 0,
      nov: ydRows[0].nov || 0,
      decm: ydRows[0].decm || 0,
      jan: ydRows[0].jan || 0,
      feb: ydRows[0].feb || 0,
      mar: ydRows[0].mar || 0,
      apr: ydRows[0].apr || 0,
      may: ydRows[0].may || 0
    } : months.reduce((acc, m) => ({ ...acc, [m]: 0 }), {});

    // 2) Get students and their attendance (left join)
    const [students] = await db.query(
      `
      SELECT 
        s.exam_no, s.student_name,
        COALESCE(a.jun, 0) as jun,
        COALESCE(a.jul, 0) as jul,
        COALESCE(a.aug, 0) as aug,
        COALESCE(a.sep, 0) as sep,
        COALESCE(a.oct, 0) as oct,
        COALESCE(a.nov, 0) as nov,
        COALESCE(a.decm, 0) as decm,
        COALESCE(a.jan, 0) as jan,
        COALESCE(a.feb, 0) as feb,
        COALESCE(a.mar, 0) as mar,
        COALESCE(a.apr, 0) as apr,
        COALESCE(a.may, 0) as may,
        COALESCE(a.total, 0) as total
      FROM students s
      LEFT JOIN attendance_students a ON s.exam_no = a.exam_no AND a.std = ? AND a.year = ? AND a.school_udise = ?
      WHERE s.eyatta = ? AND s.school_udise = ?
      ORDER BY s.exam_no
      `,
      [std, academicYear, school_udise, std, school_udise]
    );

    res.json({ success: true, year_days, students });
  } catch (err) {
    console.error("❌ Error fetching attendance:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SAVE SCHOOL WORKING DAYS =================
router.post("/year-days", async (req, res) => {
  try {
    const db = req.app.locals.db;
    // Accept either { yearDays: {jun,...} } or individual month fields in body
    const { std, year } = req.body;
    const yearDays = req.body.yearDays || (req.body.months || null);
    const academicYear = year || req.headers['x-academic-year'] || req.app.locals.academicYear || "2025-26";
    if (!std) return res.status(400).json({ error: "Standard (std) is required" });

    const school_udise = req.school_udise;
    console.log("Saving year days:", academicYear, std, school_udise, yearDays);

    const [existing] = await db.query(
      `SELECT COUNT(*) as cnt FROM attendance_year_days WHERE academic_year = ? AND std = ? AND school_udise = ?`,
      [academicYear, std, school_udise]
    );

    // build monthly values from yearDays or from body
    const vals = months.map(m => {
      const v = yearDays && yearDays[m] !== undefined ? yearDays[m] : (req.body[m] !== undefined ? req.body[m] : 0);
      return parseInt(v) || 0;
    });

    // Ensure monthly columns exist in the schema before writing (avoid writing legacy total_days)
    const [colCheck] = await db.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_year_days' AND COLUMN_NAME = 'jun' LIMIT 1`
    );

    if (colCheck.length === 0) {
      // Monthly columns not present; do not attempt to write total_days. Inform caller to run schema migration.
      return res.status(400).json({ success: false, message: 'attendance_year_days monthly columns not present in DB schema. Please run migrations to add jun..may columns.' });
    }

    const exists = existing && existing[0] && existing[0].cnt > 0;
    if (exists) {
      await db.query(
        `UPDATE attendance_year_days SET jun = ?, jul = ?, aug = ?, sep = ?, oct = ?, nov = ?, decm = ?, jan = ?, feb = ?, mar = ?, apr = ?, may = ? WHERE academic_year = ? AND std = ? AND school_udise = ?`,
        [...vals, academicYear, std, school_udise]
      );
    } else {
      await db.query(
        `INSERT INTO attendance_year_days (academic_year, std, jun, jul, aug, sep, oct, nov, decm, jan, feb, mar, apr, may, school_udise) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
        [academicYear, std, ...vals, school_udise]
      );
    }

    res.json({ success: true, message: "Saved" });
  } catch (err) {
    console.error("❌ Error saving school days:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SAVE STUDENT ATTENDANCE =================
// Expects body: { std, students: [ { exam_no, jun, jul, ... } ] }
router.post("/save", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { std, students } = req.body;
    const academicYear = req.query.year || req.headers['x-academic-year'] || req.app.locals.academicYear || "2025-26";

    if (!std) return res.status(400).json({ error: "Standard (std) is required" });
    if (!Array.isArray(students)) return res.status(400).json({ error: "students array is required" });

    const school_udise = req.school_udise;
    console.log("Saving attendance for", academicYear, std, "school", school_udise, students.length, "students");

    let savedCount = 0;
    let updatedCount = 0;

    for (const st of students) {
      const { exam_no } = st;
      const vals = months.map(m => parseInt(st[m]) || 0);
      const total = vals.reduce((a, b) => a + b, 0);

      const [existing] = await db.query(
        `SELECT * FROM attendance_students WHERE exam_no = ? AND std = ? AND year = ? AND school_udise = ?`,
        [exam_no, std, academicYear, school_udise]
      );

      if (existing.length) {
        await db.query(
          `UPDATE attendance_students SET jun = ?, jul = ?, aug = ?, sep = ?, oct = ?, nov = ?, decm = ?, jan = ?, feb = ?, mar = ?, apr = ?, may = ?, total = ? WHERE exam_no = ? AND std = ? AND year = ? AND school_udise = ?`,
          [...vals, total, exam_no, std, academicYear, school_udise]
        );
        updatedCount++;
      } else {
        await db.query(
          `INSERT INTO attendance_students (exam_no, std, year, jun, jul, aug, sep, oct, nov, decm, jan, feb, mar, apr, may, total, school_udise) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
          [exam_no, std, academicYear, ...vals, total, school_udise]
        );
        savedCount++;
      }
    }

    console.log(`Saved: ${savedCount}, Updated: ${updatedCount}`);
    res.json({ success: true, message: `Saved: ${savedCount} new, ${updatedCount} updated`, inserted: savedCount, updated: updatedCount });

  } catch (err) {
    console.error("❌ Error saving attendance:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
