const express = require("express");
const router = express.Router();

// Helper to get database connection
const getDb = (req) => req.app.locals.db;

/**
 * GET /api/nikalpatrak/cover-data
 * Returns School Info, Academic Year, and Teachers List
 */
router.get("/cover-data", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ success: false, error: "Database not connected" });

    console.log("🔍 Fetching Cover Data...");

    // 1. Get School Info (shala_mahiti)
    const [rows] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);
    
    let schoolData = {};
    let teachers = [];
    
    // Prefer the server's active academic year if set, otherwise try to infer
    const academicYear = req.app.locals.academicYear || (() => {
      const currentDb = req.app.locals.currentDatabase || "";
      const yearMatch = (currentDb || '').toString().match(/(\d{4}_\d{2})/);
      return yearMatch ? yearMatch[1].replace('_', '-') : '2025-26';
    })();

    if (rows.length > 0) {
      const s = rows[0];
      
      // Map School Details
      schoolData = {
        school_name: s.shala_name || s.school_name || s.name || "जिल्हा परिषद प्राथमिक शाळा",
        division: s.tukdi || s.division || "अ",
      };

      // 2. EXTRACT TEACHERS from teacher_1, teacher_2... columns
      for (let i = 1; i <= 7; i++) {
        const colName = `teacher_${i}`;
        if (s[colName]) {
          teachers.push({
            std: i,
            teacher_name: s[colName]
          });
        }
      }
    }

    console.log("👨‍🏫 Extracted Teachers:", teachers);

    res.json({
      success: true,
      academicYear,
      school: schoolData,
      teachers: teachers
    });

  } catch (err) {
    console.error("❌ Error in /cover-data:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/nikalpatrak/student-results
 * Query: ?std=1&term=first
 * Returns all students with their marks for master sheet
 */
router.get("/student-results", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ success: false, error: "Database not initialized" });

    const { std, term } = req.query;

    if (!std || !term) {
      return res.status(400).json({ success: false, error: "std and term are required" });
    }

    const eyatta = parseInt(std, 10);

    console.log(`🔍 Fetching student results from cce_marks: std=${eyatta}, term=${term}`);

    // Get all students for this standard
    const [students] = await db.query(
      `SELECT id, student_name, exam_no, eyatta, division, photo, gender, caste_category
       FROM students WHERE eyatta = ? AND school_udise = ? ORDER BY exam_no ASC`,
      [eyatta, req.school_udise]
    );
    // Build attendance map for this std+year to avoid per-student queries
    const academicYear = req.query.year || req.headers['x-academic-year'] || req.app.locals.academicYear || '2025-26';
    const [attendanceRows] = await db.query(
      `SELECT exam_no, total FROM attendance_students WHERE std = ? AND year = ? AND school_udise = ?`,
      [eyatta, academicYear, req.school_udise]
    );
    const attendanceMap = {};
    for (const a of attendanceRows) attendanceMap[parseInt(a.exam_no, 10)] = a.total || 0;

    // Helper: normalize various subject names to frontend keys
    const normalizeSubject = (raw) => {
      if (!raw) return '';
      const s = raw.toString().toLowerCase();
      if (s.includes('marathi') || s.includes('मराठी')) return 'marathi';
      if (s.includes('english') || s.includes('इंग्रजी')) return 'english';
      if (s.includes('math') || s.includes('गणित')) return 'maths';
      if (s.includes('evs') || s.includes('परिसर') || s.includes('environment') || s.includes('evs')) return 'evs';
      if (s.includes('art') || s.includes('कला')) return 'art';
      if (s.includes('work') || s.includes('कार्यानुभव')) return 'work_exp';
      if (s.includes('phy') || s.includes('physical') || s.includes('शा') || s.includes('शारीरिक')) return 'phy_health';
      // fallback: remove spaces/specials
      return s.replace(/[^a-z0-9_]/g, '_');
    };

    // Get marks for each student from cce_marks and aggregate
    const studentsWithMarks = [];
    for (const student of students) {
      const [marksRows] = await db.query(
        `SELECT * FROM cce_marks WHERE std = ? AND exam_no = ? AND term = ? AND school_udise = ?`,
        [eyatta, student.exam_no, term, req.school_udise]
      );

      let aggregated = null;
      if (marksRows && marksRows.length > 0) {
        aggregated = {};
        for (const r of marksRows) {
          const key = normalizeSubject(r.subject);
          if (!key) continue;

          aggregated[`${key}_fa_total`] = r.formative_total ?? 0;
          aggregated[`${key}_sa_total`] = r.summative_total ?? 0;
          aggregated[`${key}_total`] = r.grand_total ?? 0;
          aggregated[`${key}_percentage`] = r.grand_total != null ? parseFloat(r.grand_total) : 0;
        }
      }

      studentsWithMarks.push({
        ...student,
        marks: aggregated,
        attendance_total: attendanceMap[parseInt(student.exam_no, 10)] || 0,
      });
    }

    res.json({
      success: true,
      count: studentsWithMarks.length,
      students: studentsWithMarks,
    });

  } catch (err) {
    console.error("❌ Error fetching student results:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/nikalpatrak/class-summary
 * Query: ?std=1&term=first
 * Returns class-wise summary statistics
 */
router.get("/class-summary", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ success: false, error: "Database not initialized" });

    const { std, term } = req.query;
    if (!std || !term) return res.status(400).json({ success: false, error: "std and term are required" });

    const eyatta = parseInt(std, 10);
    const isHigherStd = eyatta > 2;
    const maxMarks = isHigherStd ? 700 : 600;

    // Get total students
    const [totalStudents] = await db.query("SELECT COUNT(*) as total FROM students WHERE eyatta = ? AND school_udise = ?", [eyatta, req.school_udise]);

    // UPDATED: Get students with marks from cce_marks
    const [studentsWithMarks] = await db.query(
      `SELECT COUNT(DISTINCT exam_no) as total FROM cce_marks WHERE std = ? AND term = ? AND school_udise = ?`,
      [eyatta, term, req.school_udise]
    );

    const subjects = isHigherStd
      ? ["marathi_total", "english_total", "maths_total", "evs_total", "art_total", "work_exp_total", "phy_health_total"]
      : ["marathi_total", "english_total", "maths_total", "art_total", "work_exp_total", "phy_health_total"];

    const sumQuery = subjects.map(s => `COALESCE(${s}, 0)`).join(" + ");

    // UPDATED: Using cce_marks table
    const [gradeStats] = await db.query(
      `SELECT 
        COUNT(*) as total_evaluated,
        SUM(CASE WHEN (${sumQuery}) * 100 / ${maxMarks} >= 33 THEN 1 ELSE 0 END) as passed,
        SUM(CASE WHEN (${sumQuery}) * 100 / ${maxMarks} < 33 THEN 1 ELSE 0 END) as failed,
        AVG((${sumQuery}) * 100 / ${maxMarks}) as avg_percentage
      FROM cce_marks
      WHERE std = ? AND term = ? AND school_udise = ?`,
      [eyatta, term, req.school_udise]
    );

    // UPDATED: Using cce_marks table
    const [gradeDistribution] = await db.query(
      `SELECT 
        CASE 
          WHEN percentage >= 91 THEN 'अ-1'
          WHEN percentage >= 81 THEN 'अ-2'
          WHEN percentage >= 71 THEN 'ब-1'
          WHEN percentage >= 61 THEN 'ब-2'
          WHEN percentage >= 51 THEN 'क-1'
          WHEN percentage >= 41 THEN 'क-2'
          WHEN percentage >= 33 THEN 'ड'
          WHEN percentage >= 21 THEN 'इ-1'
          ELSE 'इ-2'
        END as grade, COUNT(*) as count
      FROM (
        SELECT exam_no, (${sumQuery}) * 100 / ${maxMarks} as percentage
        FROM cce_marks WHERE std = ? AND term = ? AND school_udise = ?
      ) as results GROUP BY grade`,
      [eyatta, term, req.school_udise]
    );

    res.json({
      success: true,
      summary: {
        total_students: totalStudents[0].total,
        students_with_marks: studentsWithMarks[0].total,
        total_evaluated: gradeStats[0].total_evaluated,
        passed: gradeStats[0].passed || 0,
        failed: gradeStats[0].failed || 0,
        avg_percentage: parseFloat(gradeStats[0].avg_percentage || 0).toFixed(2),
        grade_distribution: gradeDistribution,
      },
    });
  } catch (err) {
    console.error("❌ Error fetching class summary:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/nikalpatrak/student-nikal
 * Query: ?std=1&roll_no=5&term=first
 */
router.get("/student-nikal", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ success: false, error: "Database not initialized" });

    const { std, roll_no, term } = req.query;
    if (!std || !roll_no) return res.status(400).json({ success: false, error: "std and roll_no are required" });

    const eyatta = parseInt(std, 10);
    const rollNumber = parseInt(roll_no, 10);

    const [student] = await db.query("SELECT * FROM students WHERE eyatta = ? AND exam_no = ? AND school_udise = ? LIMIT 1", [eyatta, rollNumber, req.school_udise]);
    if (student.length === 0) return res.json({ success: false, error: "Student not found" });

    const [school] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);

    let marks = {};
    
    // UPDATED: Using cce_marks table for all queries below
    if (term && term !== "all") {
      const [termMarks] = await db.query("SELECT * FROM cce_marks WHERE std = ? AND exam_no = ? AND term = ? AND school_udise = ?", [eyatta, rollNumber, term, req.school_udise]);

      if (termMarks && termMarks.length > 0) {
        const agg = {};
        for (const r of termMarks) {
          const subj = (r.subject || '').toString().toLowerCase();
          agg[`${subj}_fa_total`] = r.formative_total ?? 0;
          agg[`${subj}_sa_total`] = r.summative_total ?? 0;
          agg[`${subj}_total`] = r.grand_total ?? 0;
          agg[`${subj}_percentage`] = r.grand_total != null ? parseFloat(r.grand_total) : 0;
        }
        marks[term] = agg;
      } else {
        marks[term] = null;
      }
    } else {
      const [term1] = await db.query("SELECT * FROM cce_marks WHERE std = ? AND exam_no = ? AND term = 'first' AND school_udise = ?", [eyatta, rollNumber, req.school_udise]);
      const [term2] = await db.query("SELECT * FROM cce_marks WHERE std = ? AND exam_no = ? AND term = 'second' AND school_udise = ?", [eyatta, rollNumber, req.school_udise]);

      const makeAgg = (rows) => {
        if (!rows || rows.length === 0) return null;
        const agg = {};
        for (const r of rows) {
          const subj = (r.subject || '').toString().toLowerCase();
          agg[`${subj}_fa_total`] = r.formative_total ?? 0;
          agg[`${subj}_sa_total`] = r.summative_total ?? 0;
          agg[`${subj}_total`] = r.grand_total ?? 0;
          agg[`${subj}_percentage`] = r.grand_total != null ? parseFloat(r.grand_total) : 0;
        }
        return agg;
      };

      marks.first = makeAgg(term1);
      marks.second = makeAgg(term2);
    }

    res.json({ success: true, student: student[0], school: school[0], marks: marks });
  } catch (err) {
    console.error("❌ Error fetching student nikal:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});


  /**
   * GET /api/nikalpatrak/caste-summary
   * Query: ?std=1&term=first&year=2025-26
   * Returns caste-wise and grade-wise (श्रेणी) counts split by gender
   */
  router.get("/caste-summary", async (req, res) => {
    try {
      const db = req.app.locals.db;
      if (!db) return res.status(500).json({ success: false, error: "Database not initialized" });

      const { std, term } = req.query;
      if (!std || !term) return res.status(400).json({ success: false, error: "std and term are required" });

      const eyatta = parseInt(std, 10);
      const isHigherStd = eyatta > 2;
      const maxMarks = isHigherStd ? 700 : 600;

      // Fetch school info if available
      const [schoolRows] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);
      const school = schoolRows && schoolRows.length ? schoolRows[0] : {};

      // Get students and their total marks (sum of grand_total in cce_marks for the term)
      // Only include students who have at least one mark row for the requested term
      const [rows] = await db.query(
        `SELECT s.exam_no, s.gender, s.caste_category, SUM(cm.grand_total) as total_marks
         FROM students s
         INNER JOIN cce_marks cm ON cm.std = s.eyatta AND cm.exam_no = s.exam_no AND cm.term = ? AND cm.school_udise = ?
         WHERE s.eyatta = ? AND s.school_udise = ?
         GROUP BY s.exam_no, s.gender, s.caste_category`,
        [term, req.school_udise, eyatta, req.school_udise]
      );

      // Also fetch per-subject marks for the term
      const [subjectRows] = await db.query(
        `SELECT s.exam_no, s.gender, s.caste_category, cm.subject, cm.grand_total
         FROM students s
         INNER JOIN cce_marks cm ON cm.std = s.eyatta AND cm.exam_no = s.exam_no AND cm.term = ? AND cm.school_udise = ?
         WHERE s.eyatta = ? AND s.school_udise = ?`,
        [term, req.school_udise, eyatta, req.school_udise]
      );

      // Categories and grade labels used by frontend
      const categories = ["SC", "ST", "VJ/NT", "OBC", "SBC", "GEN", "MINO"];
      const gradeLabels = ["अ-1", "अ-2", "ब-1", "ब-2", "क-1", "क-2", "ड", "इ-1", "इ-2"];

      const getGrade = (percentage) => {
        if (percentage >= 91) return "अ-1";
        if (percentage >= 81) return "अ-2";
        if (percentage >= 71) return "ब-1";
        if (percentage >= 61) return "ब-2";
        if (percentage >= 51) return "क-1";
        if (percentage >= 41) return "क-2";
        if (percentage >= 33) return "ड";
        if (percentage >= 21) return "इ-1";
        return "इ-2";
      };

      const normalizeSubjectLabel = (raw) => {
        if (!raw) return 'अन्य';
        const s = raw.toString().toLowerCase();
        if (s.includes('marathi') || s.includes('मराठी')) return 'मराठी';
        if (s.includes('english') || s.includes('इंग्रजी')) return 'इंग्रजी';
        if (s.includes('math') || s.includes('गणित')) return 'गणित';
        if (s.includes('evs') || s.includes('परिसर') || s.includes('environment')) return 'परिसर अभ्यास';
        if (s.includes('art') || s.includes('कला')) return 'कला';
        if (s.includes('work') || s.includes('कार्यानुभव')) return 'कार्यानुभव';
        if (s.includes('phy') || s.includes('physical') || s.includes('शारीरिक')) return 'शारीरिक शिक्षण';
        return raw.toString();
      };

      // Build normalized subjects list
      const subjectsSet = new Set();
      for (const r of subjectRows) {
        const n = normalizeSubjectLabel(r.subject);
        if (n) subjectsSet.add(n);
      }
      const subjects = Array.from(subjectsSet);

      // Initialize summary structure: summary[category][subject][grade] = {Male, Female, Total}
      const summary = {};
      for (const cat of categories) {
        summary[cat] = {};
        for (const sub of subjects) {
          summary[cat][sub] = {};
          for (const g of gradeLabels) summary[cat][sub][g] = { Male: 0, Female: 0, Total: 0 };
        }
        summary[cat].rowTotals = { Male: 0, Female: 0, Total: 0 };
      }

      // Populate rowTotals using per-student total (overall grade per student)
      const normalizeCaste = (raw) => {
        if (!raw) return 'GEN';
        const s = raw.toString().trim().toUpperCase();
        if (s.includes('SC')) return 'SC';
        if (s.includes('ST')) return 'ST';
        if (s.includes('VJ') || s.includes('NT') || s.includes('VJ/NT') || s.includes('VJNT')) return 'VJ/NT';
        if (s.includes('OBC')) return 'OBC';
        if (s.includes('SBC')) return 'SBC';
        if (s.includes('MIN') || s.includes('MINO') || s.includes('MINORITY')) return 'MINO';
        return 'GEN';
      };

      const normalizeGender = (raw) => {
        if (!raw) return 'Male';
        const s = raw.toString().trim().toLowerCase();
        if (s === 'f' || s === 'female' || s === 'girl' || s === 'mul' || s === 'female ') return 'Female';
        return 'Male';
      };

      for (const r of rows) {
        const usedCat = normalizeCaste(r.caste_category);

        const totalMarks = parseFloat(r.total_marks || 0);
        const percentage = maxMarks > 0 ? (totalMarks * 100) / maxMarks : 0;
        const grade = getGrade(percentage);

        const gender = normalizeGender(r.gender);

        summary[usedCat].rowTotals[gender] = (summary[usedCat].rowTotals[gender] || 0) + 1;
        summary[usedCat].rowTotals.Total = (summary[usedCat].rowTotals.Total || 0) + 1;
      }

      // Populate subject-wise grade counts
      for (const r of subjectRows) {
        const usedCat = normalizeCaste(r.caste_category);

        const subj = normalizeSubjectLabel(r.subject);
        const mark = parseFloat(r.grand_total || 0);
        const percentage = mark; // assume grand_total is already percentage/out-of-100 for subject
        const grade = getGrade(percentage);

        const gender = normalizeGender(r.gender);

        if (!summary[usedCat][subj]) {
          summary[usedCat][subj] = {};
          for (const g of gradeLabels) summary[usedCat][subj][g] = { Male: 0, Female: 0, Total: 0 };
        }

        summary[usedCat][subj][grade][gender] = (summary[usedCat][subj][grade][gender] || 0) + 1;
        summary[usedCat][subj][grade].Total = (summary[usedCat][subj][grade].Total || 0) + 1;
      }

      res.json({ success: true, school, term, subjects, summary });
    } catch (err) {
      console.error("❌ Error fetching caste summary:", err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

module.exports = router;

// --- New endpoint: overall caste & grade summary (across subjects) ---
router.get("/caste-summary-overall", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ success: false, error: "Database not initialized" });

    const { std, term } = req.query;
    if (!std || !term) return res.status(400).json({ success: false, error: "std and term are required" });

    const eyatta = parseInt(std, 10);
    const isHigherStd = eyatta > 2;
    const maxMarks = isHigherStd ? 700 : 600;

    // Fetch school info if available (tenant-scoped)
    const [schoolRows] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);
    const school = schoolRows && schoolRows.length ? schoolRows[0] : {};

    // Get per-student total marks for the term (tenant-scoped)
    const [rows] = await db.query(
      `SELECT s.exam_no, s.gender, s.caste_category, SUM(cm.grand_total) as total_marks
       FROM students s
       INNER JOIN cce_marks cm ON cm.std = s.eyatta AND cm.exam_no = s.exam_no AND cm.term = ? AND cm.school_udise = ?
       WHERE s.eyatta = ? AND s.school_udise = ?
       GROUP BY s.exam_no, s.gender, s.caste_category`,
      [term, req.school_udise, eyatta, req.school_udise]
    );

    const categories = ["SC", "ST", "VJ/NT", "OBC", "SBC", "GEN", "MINO"];
    const gradeLabels = ["अ-1", "अ-2", "ब-1", "ब-2", "क-1", "क-2", "ड", "इ-1", "इ-2"];

    const getGrade = (percentage) => {
      if (percentage >= 91) return "अ-1";
      if (percentage >= 81) return "अ-2";
      if (percentage >= 71) return "ब-1";
      if (percentage >= 61) return "ब-2";
      if (percentage >= 51) return "क-1";
      if (percentage >= 41) return "क-2";
      if (percentage >= 33) return "ड";
      if (percentage >= 21) return "इ-1";
      return "इ-2";
    };

    const normalizeCaste = (raw) => {
      if (!raw) return 'GEN';
      const s = raw.toString().trim().toUpperCase();
      if (s.includes('SC')) return 'SC';
      if (s.includes('ST')) return 'ST';
      if (s.includes('VJ') || s.includes('NT') || s.includes('VJ/NT') || s.includes('VJNT')) return 'VJ/NT';
      if (s.includes('OBC')) return 'OBC';
      if (s.includes('SBC')) return 'SBC';
      if (s.includes('MIN') || s.includes('MINO') || s.includes('MINORITY')) return 'MINO';
      return 'GEN';
    };

    const normalizeGender = (raw) => {
      if (!raw) return 'Male';
      const s = raw.toString().trim().toLowerCase();
      if (s === 'f' || s === 'female' || s === 'girl' || s === 'mul') return 'Female';
      return 'Male';
    };

    // Initialize empty summary
    const summary = {};
    for (const cat of categories) {
      summary[cat] = {};
      for (const g of gradeLabels) summary[cat][g] = { Male: 0, Female: 0, Total: 0 };
      summary[cat].rowTotals = { Male: 0, Female: 0, Total: 0 };
    }

    // Populate
    for (const r of rows) {
      const usedCat = normalizeCaste(r.caste_category);
      const gender = normalizeGender(r.gender);

      const totalMarks = parseFloat(r.total_marks || 0);
      const percentage = maxMarks > 0 ? (totalMarks * 100) / maxMarks : 0;
      const grade = getGrade(percentage);

      summary[usedCat][grade][gender] = (summary[usedCat][grade][gender] || 0) + 1;
      summary[usedCat][grade].Total = (summary[usedCat][grade].Total || 0) + 1;

      summary[usedCat].rowTotals[gender] = (summary[usedCat].rowTotals[gender] || 0) + 1;
      summary[usedCat].rowTotals.Total = (summary[usedCat].rowTotals.Total || 0) + 1;
    }

    res.json({ success: true, school, term, summary });
  } catch (err) {
    console.error('❌ Error fetching caste summary overall:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});