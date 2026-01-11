// routes/varnanatmak.js
const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { setSchoolContext, requireSchool } = require("../middleware/schoolContext");

// Protect all varnanatmak routes and set school context
router.use(verifyToken, setSchoolContext, requireSchool);

/**
 * GET /api/varnanatmak/student
 * Query: ?std=1&roll_no=5
 * Returns student name and details for वर्णनात्मक entry page.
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

    const { std, roll_no } = req.query;

    if (!std || !roll_no) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no are required",
      });
    }

    const eyatta = parseInt(std, 10);
    const examNo = parseInt(roll_no, 10);

    if (isNaN(eyatta) || isNaN(examNo)) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no must be valid numbers",
      });
    }

    console.log(`🔍 Varnanatmak - Searching student: eyatta=${eyatta}, exam_no=${examNo}`);

    const school_udise = req.school_udise;
    const [rows] = await db.query(
      `SELECT id, student_name, eyatta, exam_no, division, gender, register_no, photo
       FROM students
       WHERE eyatta = ? AND exam_no = ? AND school_udise = ?
       LIMIT 1`,
      [eyatta, examNo, school_udise]
    );

    if (rows.length > 0) {
      const student = rows[0];
      console.log(`✅ Student found: ${student.student_name}`);

      return res.json({
        success: true,
        student: {
          id: student.id,
          student_name: student.student_name,
          eyatta: student.eyatta,
          exam_no: student.exam_no,
          division: student.division,
          gender: student.gender,
          register_no: student.register_no,
          photo: student.photo,
        },
      });
    }

    // Debug info if not found
    const [debugRows] = await db.query(
      `SELECT COUNT(*) as total, MIN(exam_no) as min_roll, MAX(exam_no) as max_roll
       FROM students WHERE eyatta = ? AND school_udise = ?`,
      [eyatta, school_udise]
    );

    console.log(`❌ Student not found. Total students in std ${eyatta}: ${debugRows[0].total}`);

    return res.json({
      success: false,
      error: "Student not found",
      debug: {
        searched_eyatta: eyatta,
        searched_exam_no: examNo,
        total_students_in_std: debugRows[0].total,
        exam_no_range: `${debugRows[0].min_roll || "N/A"} - ${debugRows[0].max_roll || "N/A"}`,
      },
    });
  } catch (err) {
    console.error("❌ Error fetching student for varnanatmak:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * GET /api/varnanatmak/record
 * Query: ?std=1&roll_no=5&term=first
 * Used by VarnanatmakEntry to load existing remarks.
 */
router.get("/record", async (req, res) => {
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
    const rollNo = parseInt(roll_no, 10);

    if (isNaN(eyatta) || isNaN(rollNo)) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no must be valid numbers",
      });
    }

    const school_udise = req.school_udise;
    const [rows] = await db.query(
      `SELECT * FROM varnanatmak_nondi
       WHERE std = ? AND roll_no = ? AND term = ? AND school_udise = ?
       LIMIT 1`,
      [eyatta, rollNo, term, school_udise]
    );

    if (rows.length > 0) {
      const row = rows[0];
      const joinParts = (r, base) => {
        if (r[base]) return r[base];
        const p1 = r[`${base}_1`] || "";
        const p2 = r[`${base}_2`] || "";
        const p3 = r[`${base}_3`] || "";
        const joined = [p1, p2, p3].filter(x => x && x !== "").join(" | ");
        return joined;
      };

      // Spread raw row first, then override joined fields with values
      // constructed from per-part columns so they are never accidentally
      // overwritten by null/empty legacy columns.
      const recordOut = {
        ...row,
        marathi: joinParts(row, 'marathi'),
        english: joinParts(row, 'english'),
        maths: joinParts(row, 'maths'),
        evs: joinParts(row, 'evs'),
        art: joinParts(row, 'art'),
        work_exp: joinParts(row, 'work_exp'),
        phy_health: joinParts(row, 'phy_health'),
        vishesh_pragati: joinParts(row, 'vishesh_pragati'),
        avad_chhand: joinParts(row, 'avad_chhand'),
        avashyak_sudharana: joinParts(row, 'avashyak_sudharana'),
      };

      return res.json({ success: true, record: recordOut });
    }

    return res.json({
      success: false,
      message: "No record found",
    });
  } catch (err) {
    console.error("❌ Error fetching varnanatmak record:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/**
 * POST /api/varnanatmak/record
 * Body: { std, roll_no, term, marathi, english, maths, evs, art,
 *         work_exp, phy_health, vishesh_pragati, avad_chhand, avashyak_sudharana }
 * Inserts or updates record.
 */
router.post("/record", async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not initialized",
      });
    }

    const body = req.body || {};
    const std = body.std;
    const roll_no = body.roll_no;
    const term = body.term;

    // Accept either joined fields (marathi) or separate parts (marathi_1..3). Normalize into parts.
    const normalizeParts = (b, base) => {
      if (b[`${base}_1`] !== undefined || b[`${base}_2`] !== undefined || b[`${base}_3`] !== undefined) {
        return [b[`${base}_1`] || "", b[`${base}_2`] || "", b[`${base}_3`] || ""];
      }
      const val = b[base] || "";
      if (typeof val === 'string') {
        const parts = val.split(' | ');
        return [parts[0] || "", parts[1] || "", parts[2] || ""];
      }
      return ["", "", ""];
    };

    const [marathi_1, marathi_2, marathi_3] = normalizeParts(body, 'marathi');
    const [english_1, english_2, english_3] = normalizeParts(body, 'english');
    const [maths_1, maths_2, maths_3] = normalizeParts(body, 'maths');
    const [evs_1, evs_2, evs_3] = normalizeParts(body, 'evs');
    const [art_1, art_2, art_3] = normalizeParts(body, 'art');
    const [work_exp_1, work_exp_2, work_exp_3] = normalizeParts(body, 'work_exp');
    const [phy_health_1, phy_health_2, phy_health_3] = normalizeParts(body, 'phy_health');
    const [vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3] = normalizeParts(body, 'vishesh_pragati');
    const [avad_chhand_1, avad_chhand_2, avad_chhand_3] = normalizeParts(body, 'avad_chhand');
    const [avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3] = normalizeParts(body, 'avashyak_sudharana');

    // Also keep joined values for compatibility
    const marathi = body.marathi || [marathi_1, marathi_2, marathi_3].filter(x=>x).join(' | ');
    const english = body.english || [english_1, english_2, english_3].filter(x=>x).join(' | ');
    const maths = body.maths || [maths_1, maths_2, maths_3].filter(x=>x).join(' | ');
    const evs = body.evs || [evs_1, evs_2, evs_3].filter(x=>x).join(' | ');
    const art = body.art || [art_1, art_2, art_3].filter(x=>x).join(' | ');
    const work_exp = body.work_exp || [work_exp_1, work_exp_2, work_exp_3].filter(x=>x).join(' | ');
    const phy_health = body.phy_health || [phy_health_1, phy_health_2, phy_health_3].filter(x=>x).join(' | ');
    const vishesh_pragati = body.vishesh_pragati || [vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3].filter(x=>x).join(' | ');
    const avad_chhand = body.avad_chhand || [avad_chhand_1, avad_chhand_2, avad_chhand_3].filter(x=>x).join(' | ');
    const avashyak_sudharana = body.avashyak_sudharana || [avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3].filter(x=>x).join(' | ');

    if (!std || !roll_no || !term) {
      return res.status(400).json({
        success: false,
        error: "std, roll_no and term are required",
      });
    }

    const eyatta = parseInt(std, 10);
    const rollNo = parseInt(roll_no, 10);

    if (isNaN(eyatta) || isNaN(rollNo)) {
      return res.status(400).json({
        success: false,
        error: "std and roll_no must be valid numbers",
      });
    }

    // Check if record exists
    const school_udise = req.school_udise;

    const [existing] = await db.query(
      `SELECT 1 FROM varnanatmak_nondi
       WHERE std = ? AND roll_no = ? AND term = ? AND school_udise = ?`,
      [eyatta, rollNo, term, school_udise]
    );

    // Choose whether to also write the legacy joined columns. By default we only
    // write the new per-part columns. Set WRITE_OLD_VARNANATMAK=1 to keep old behavior.
    const writeOld = process.env.WRITE_OLD_VARNANATMAK === '1';

    if (existing.length > 0) {
      if (writeOld) {
        // Backwards-compatible update: update both joined and per-part columns
        await db.query(
          `UPDATE varnanatmak_nondi
           SET marathi = ?, marathi_1 = ?, marathi_2 = ?, marathi_3 = ?,
               english = ?, english_1 = ?, english_2 = ?, english_3 = ?,
               maths = ?, maths_1 = ?, maths_2 = ?, maths_3 = ?,
               evs = ?, evs_1 = ?, evs_2 = ?, evs_3 = ?,
               art = ?, art_1 = ?, art_2 = ?, art_3 = ?,
               work_exp = ?, work_exp_1 = ?, work_exp_2 = ?, work_exp_3 = ?,
               phy_health = ?, phy_health_1 = ?, phy_health_2 = ?, phy_health_3 = ?,
               vishesh_pragati = ?, vishesh_pragati_1 = ?, vishesh_pragati_2 = ?, vishesh_pragati_3 = ?,
               avad_chhand = ?, avad_chhand_1 = ?, avad_chhand_2 = ?, avad_chhand_3 = ?,
               avashyak_sudharana = ?, avashyak_sudharana_1 = ?, avashyak_sudharana_2 = ?, avashyak_sudharana_3 = ?
           WHERE std = ? AND roll_no = ? AND term = ? AND school_udise = ?`,
          [
            marathi,
            marathi_1, marathi_2, marathi_3,
            english,
            english_1, english_2, english_3,
            maths,
            maths_1, maths_2, maths_3,
            evs,
            evs_1, evs_2, evs_3,
            art,
            art_1, art_2, art_3,
            work_exp,
            work_exp_1, work_exp_2, work_exp_3,
            phy_health,
            phy_health_1, phy_health_2, phy_health_3,
            vishesh_pragati,
            vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
            avad_chhand,
            avad_chhand_1, avad_chhand_2, avad_chhand_3,
            avashyak_sudharana,
            avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3,
            eyatta,
            rollNo,
            term,
            school_udise,
          ]
        );
      } else {
        // Update only per-part columns (do not touch legacy joined columns)
        await db.query(
          `UPDATE varnanatmak_nondi
           SET marathi_1 = ?, marathi_2 = ?, marathi_3 = ?,
               english_1 = ?, english_2 = ?, english_3 = ?,
               maths_1 = ?, maths_2 = ?, maths_3 = ?,
               evs_1 = ?, evs_2 = ?, evs_3 = ?,
               art_1 = ?, art_2 = ?, art_3 = ?,
               work_exp_1 = ?, work_exp_2 = ?, work_exp_3 = ?,
               phy_health_1 = ?, phy_health_2 = ?, phy_health_3 = ?,
               vishesh_pragati_1 = ?, vishesh_pragati_2 = ?, vishesh_pragati_3 = ?,
               avad_chhand_1 = ?, avad_chhand_2 = ?, avad_chhand_3 = ?,
               avashyak_sudharana_1 = ?, avashyak_sudharana_2 = ?, avashyak_sudharana_3 = ?
           WHERE std = ? AND roll_no = ? AND term = ? AND school_udise = ?`,
          [
            marathi_1, marathi_2, marathi_3,
            english_1, english_2, english_3,
            maths_1, maths_2, maths_3,
            evs_1, evs_2, evs_3,
            art_1, art_2, art_3,
            work_exp_1, work_exp_2, work_exp_3,
            phy_health_1, phy_health_2, phy_health_3,
            vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
            avad_chhand_1, avad_chhand_2, avad_chhand_3,
            avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3,
            eyatta,
            rollNo,
            term,
            school_udise,
          ]
        );
      }

      return res.json({
        success: true,
        action: "updated",
        message: "Record updated successfully",
        writeOld: writeOld,
      });
    }

    // INSERT - build column list depending on whether we write legacy joined columns
    if (writeOld) {
      await db.query(
        `INSERT INTO varnanatmak_nondi 
         (school_udise, roll_no, std, term,
          marathi, marathi_1, marathi_2, marathi_3,
          english, english_1, english_2, english_3,
          maths, maths_1, maths_2, maths_3,
          evs, evs_1, evs_2, evs_3,
          art, art_1, art_2, art_3,
          work_exp, work_exp_1, work_exp_2, work_exp_3,
          phy_health, phy_health_1, phy_health_2, phy_health_3,
          vishesh_pragati, vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
          avad_chhand, avad_chhand_1, avad_chhand_2, avad_chhand_3,
          avashyak_sudharana, avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          school_udise,
          rollNo,
          eyatta,
          term,
          marathi, marathi_1, marathi_2, marathi_3,
          english, english_1, english_2, english_3,
          maths, maths_1, maths_2, maths_3,
          evs, evs_1, evs_2, evs_3,
          art, art_1, art_2, art_3,
          work_exp, work_exp_1, work_exp_2, work_exp_3,
          phy_health, phy_health_1, phy_health_2, phy_health_3,
          vishesh_pragati, vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
          avad_chhand, avad_chhand_1, avad_chhand_2, avad_chhand_3,
          avashyak_sudharana, avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3,
        ]
      );
    } else {
      await db.query(
        `INSERT INTO varnanatmak_nondi 
         (school_udise, roll_no, std, term,
          marathi_1, marathi_2, marathi_3,
          english_1, english_2, english_3,
          maths_1, maths_2, maths_3,
          evs_1, evs_2, evs_3,
          art_1, art_2, art_3,
          work_exp_1, work_exp_2, work_exp_3,
          phy_health_1, phy_health_2, phy_health_3,
          vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
          avad_chhand_1, avad_chhand_2, avad_chhand_3,
          avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          school_udise,
          rollNo,
          eyatta,
          term,
          marathi_1, marathi_2, marathi_3,
          english_1, english_2, english_3,
          maths_1, maths_2, maths_3,
          evs_1, evs_2, evs_3,
          art_1, art_2, art_3,
          work_exp_1, work_exp_2, work_exp_3,
          phy_health_1, phy_health_2, phy_health_3,
          vishesh_pragati_1, vishesh_pragati_2, vishesh_pragati_3,
          avad_chhand_1, avad_chhand_2, avad_chhand_3,
          avashyak_sudharana_1, avashyak_sudharana_2, avashyak_sudharana_3,
        ]
      );
    }

    return res.json({
      success: true,
      action: "inserted",
      message: "Record saved successfully",
      writeOld: writeOld,
    });
  } catch (err) {
    console.error("❌ Error saving varnanatmak record:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

router.get("/all", async (req, res) => {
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

    // Join with students table to get names
    const school_udise = req.school_udise;
    const [rows] = await db.query(
      `SELECT 
        v.*,
        s.student_name
      FROM varnanatmak_nondi v
      INNER JOIN students s ON v.roll_no = s.exam_no AND v.std = s.eyatta AND s.school_udise = ?
      WHERE v.std = ? AND v.school_udise = ?
      ORDER BY v.term, v.roll_no ASC`,
      [school_udise, eyatta, school_udise]
    );

    console.log(`✅ Found ${rows.length} varnanatmak records for std ${eyatta}`);
    // Ensure joined fields are constructed from per-part columns so views
    // receive the combined text even if legacy joined columns are empty.
    const joinParts = (r, base) => {
      if (r[base]) return r[base];
      const p1 = r[`${base}_1`] || "";
      const p2 = r[`${base}_2`] || "";
      const p3 = r[`${base}_3`] || "";
      return [p1, p2, p3].filter(x => x && x !== "").join(" | ");
    };

    const mapped = rows.map(r => ({
      ...r,
      marathi: joinParts(r, 'marathi'),
      english: joinParts(r, 'english'),
      maths: joinParts(r, 'maths'),
      evs: joinParts(r, 'evs'),
      art: joinParts(r, 'art'),
      work_exp: joinParts(r, 'work_exp'),
      phy_health: joinParts(r, 'phy_health'),
      vishesh_pragati: joinParts(r, 'vishesh_pragati'),
      avad_chhand: joinParts(r, 'avad_chhand'),
      avashyak_sudharana: joinParts(r, 'avashyak_sudharana'),
    }));

    res.json({
      success: true,
      count: mapped.length,
      records: mapped,
    });
  } catch (err) {
    console.error("❌ Error fetching all varnanatmak records:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

router.get("/remarks", async (req, res) => {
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

    console.log(`🔍 Fetching remarks: std=${eyatta}, roll_no=${rollNumber}, term=${term}`);

    // First, check what tables exist
    const [tables] = await db.query("SHOW TABLES");
    console.log("📋 Available tables:", tables.map(t => Object.values(t)[0]));

    // Look for varnanatmak table
    const varnanatmakTable = tables.find(t => {
      const tableName = Object.values(t)[0].toLowerCase();
      return tableName.includes('varnanatmak') || tableName.includes('descriptive');
    });

    if (!varnanatmakTable) {
      console.error("❌ No varnanatmak table found");
      return res.json({
        success: false,
        message: "Remarks table not found in database",
        remarks: {},
        availableTables: tables.map(t => Object.values(t)[0]),
      });
    }

    const actualTableName = Object.values(varnanatmakTable)[0];
    console.log(`✅ Using table: ${actualTableName}`);

    // Check table structure
    const [columns] = await db.query(`DESCRIBE ${actualTableName}`);
    console.log(`📊 Table columns:`, columns.map(c => c.Field));

    // Try to fetch the data
    // If the table includes a school_udise column, restrict by it
    const hasSchoolUdise = columns.some(c => c.Field === 'school_udise');
    let rows;
    if (hasSchoolUdise) {
      const [r] = await db.query(
        `SELECT * FROM ${actualTableName}
         WHERE std = ? AND roll_no = ? AND term = ? AND school_udise = ?
         LIMIT 1`,
        [eyatta, rollNumber, term, req.school_udise]
      );
      rows = r;
    } else {
      const [r] = await db.query(
        `SELECT * FROM ${actualTableName}
         WHERE std = ? AND roll_no = ? AND term = ?
         LIMIT 1`,
        [eyatta, rollNumber, term]
      );
      rows = r;
    }

    console.log(`🔎 Query result:`, rows);

    if (rows.length > 0) {
      const remarks = rows[0];
      console.log(`✅ Found remarks for ${term}`);

      const joinParts = (r, base) => {
        if (r[base]) return r[base];
        const p1 = r[`${base}_1`] || "";
        const p2 = r[`${base}_2`] || "";
        const p3 = r[`${base}_3`] || "";
        return [p1, p2, p3].filter(x => x && x !== "").join(" | ");
      };

      res.json({
        success: true,
        remarks: {
          marathi: joinParts(remarks, 'marathi'),
          english: joinParts(remarks, 'english'),
          maths: joinParts(remarks, 'maths'),
          evs: joinParts(remarks, 'evs'),
          art: joinParts(remarks, 'art'),
          work_exp: joinParts(remarks, 'work_exp'),
          phy_health: joinParts(remarks, 'phy_health'),
          vishesh_pragati: joinParts(remarks, 'vishesh_pragati'),
          avad_chhand: joinParts(remarks, 'avad_chhand'),
          avashyak_sudharana: joinParts(remarks, 'avashyak_sudharana'),
        },
        debug: {
          table: actualTableName,
          fields: Object.keys(remarks),
        },
      });
    } else {
      console.log(`⚠️ No remarks found for ${term}`);
      
      // Check if any data exists for this student
      const [allRows] = await db.query(
        `SELECT * FROM ${actualTableName} WHERE std = ? AND roll_no = ? LIMIT 5`,
        [eyatta, rollNumber]
      );
      
      console.log(`🔍 Available data for this student:`, allRows);

      res.json({
        success: false,
        message: "No remarks found for this student and term",
        remarks: {},
        debug: {
          availableData: allRows.length,
          queryParams: { std: eyatta, roll_no: rollNumber, term },
        },
      });
    }
  } catch (err) {
    console.error("❌ Error fetching remarks:", err);
    res.status(500).json({
      success: false,
      error: err.message,
      stack: err.stack,
    });
  }
});

module.exports = router;
