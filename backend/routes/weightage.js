const express = require("express");
const router = express.Router();

// Middleware already applied in server.js: verifyToken, setSchoolContext, requireSchool

/**
 * GET /api/weightage/config
 * Query: ?std=1&subject=मराठी&term=first
 * Get weightage configuration for a specific std, subject, term
 */
router.get("/config", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const school_udise = req.school_udise;

    const { std, subject, term } = req.query;
    const academic_year = req.app.locals.academicYear || '';

    if (!std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "std, subject, and term are required",
      });
    }

    console.log(`🔍 Fetching weightage config: school=${school_udise}, std=${std}, subject=${subject}, term=${term}`);

    const [config] = await db.query(
      `SELECT * FROM weightage_config 
       WHERE school_udise = ? AND std = ? AND subject = ? AND term = ? AND academic_year = ?
       LIMIT 1`,
      [school_udise, parseInt(std), subject, term, academic_year]
    );

    if (config.length === 0) {
  // Return default values based on standard
  const isStd12 = parseInt(std) <= 2;
  
  return res.json({
    success: true,
    config: {
      std: parseInt(std),
      subject: subject,
      term: term,
      a1_max: 0,  // Changed from 10 to 0
      a2_max: 0,  // Changed from 10 to 0
      a3_max: 0,  // Changed from 10 to 0
      a4_max: 0,  // Changed from 10 to 0
      a5_max: 0,  // Changed from 10 to 0
      a6_max: 0,  // Changed from 10 to 0
      a7_max: 0,  // Changed from 10 to 0
      a8_max: 0,  // Changed from 10 to 0
      formative_total_max: 0,  // Changed from 60/70 to 0
      written_max: 0,  // Changed from 20/10 to 0
      practical_max: 0,  // Changed from 10 to 0
      oral_max: 0,  // Changed from 10 to 0
      summative_total_max: 0,  // Changed from 40/30 to 0
      grand_total_max: 0,  // Changed from 100 to 0
      isDefault: true,
    },
  });
}

    res.json({
      success: true,
      config: {
        ...config[0],
        isDefault: false,
      },
    });

  } catch (err) {
    console.error("❌ Error fetching weightage config:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/weightage/all
 * Query: ?std=1&term=first
 * Get all weightage configs for a standard and term
 */
router.get("/all", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const school_udise = req.school_udise;

    const { std, term } = req.query;
    const academic_year = req.app.locals.academicYear || '';

    if (!std || !term) {
      return res.status(400).json({
        success: false,
        error: "std and term are required",
      });
    }

    console.log(`🔍 Fetching all weightage configs: school=${school_udise}, std=${std}, term=${term}`);

    const [configs] = await db.query(
      `SELECT * FROM weightage_config 
       WHERE school_udise = ? AND std = ? AND term = ? AND academic_year = ?
       ORDER BY subject ASC`,
      [school_udise, parseInt(std), term, academic_year]
    );

    res.json({
      success: true,
      count: configs.length,
      configs: configs,
    });

  } catch (err) {
    console.error("❌ Error fetching all weightage configs:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/weightage/save
 * Save or update weightage configuration
 */
router.post("/save", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const school_udise = req.school_udise;

    const {
      std,
      subject,
      term,
      a1_max,
      a2_max,
      a3_max,
      a4_max,
      a5_max,
      a6_max,
      a7_max,
      a8_max,
      formative_total_max,
      written_max,
      practical_max,
      oral_max,
      summative_total_max,
      grand_total_max,
    } = req.body;
    const academic_year = req.app.locals.academicYear || '';

    // Validation
    if (!std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "std, subject, and term are required",
      });
    }

    // Validate totals
    const formativeSum = (a1_max || 0) + (a2_max || 0) + (a3_max || 0) + 
                         (a4_max || 0) + (a5_max || 0) + (a6_max || 0) + 
                         (a7_max || 0) + (a8_max || 0);

    const summativeSum = (written_max || 0) + (practical_max || 0) + (oral_max || 0);

    if (formativeSum !== formative_total_max) {
      return res.status(400).json({
        success: false,
        error: `आकारिक गुण एकूण चुकीचा आहे. मिळालेला: ${formativeSum}, अपेक्षित: ${formative_total_max}`,
      });
    }

    if (summativeSum !== summative_total_max) {
      return res.status(400).json({
        success: false,
        error: `संकलित गुण एकूण चुकीचा आहे. मिळालेला: ${summativeSum}, अपेक्षित: ${summative_total_max}`,
      });
    }

    if ((formative_total_max + summative_total_max) !== grand_total_max) {
      return res.status(400).json({
        success: false,
        error: `एकूण गुण 100 असावेत`,
      });
    }

    console.log(`💾 Saving weightage config: school=${school_udise}, std=${std}, subject=${subject}, term=${term}`);

    // Insert or update
    await db.query(
      `INSERT INTO weightage_config 
       (school_udise, std, subject, term, academic_year,
        a1_max, a2_max, a3_max, a4_max, a5_max, a6_max, a7_max, a8_max, formative_total_max,
        written_max, practical_max, oral_max, summative_total_max, grand_total_max)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        a1_max = VALUES(a1_max),
        a2_max = VALUES(a2_max),
        a3_max = VALUES(a3_max),
        a4_max = VALUES(a4_max),
        a5_max = VALUES(a5_max),
        a6_max = VALUES(a6_max),
        a7_max = VALUES(a7_max),
        a8_max = VALUES(a8_max),
        formative_total_max = VALUES(formative_total_max),
        written_max = VALUES(written_max),
        practical_max = VALUES(practical_max),
        oral_max = VALUES(oral_max),
        summative_total_max = VALUES(summative_total_max),
        grand_total_max = VALUES(grand_total_max),
        updated_at = NOW()`,
      [
        school_udise,
        parseInt(std),
        subject,
        term,
        academic_year,
        a1_max || 0,
        a2_max || 0,
        a3_max || 0,
        a4_max || 0,
        a5_max || 0,
        a6_max || 0,
        a7_max || 0,
        a8_max || 0,
        formative_total_max || 0,
        written_max || 0,
        practical_max || 0,
        oral_max || 0,
        summative_total_max || 0,
        grand_total_max || 0,
      ]
    );

    console.log(`✅ Weightage config saved successfully`);

    res.json({
      success: true,
      message: "भारांश यशस्वीरित्या जतन केला",
    });

  } catch (err) {
    console.error("❌ Error saving weightage config:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/weightage/bulk-save
 * Save weightage for all subjects at once
 */
router.post("/bulk-save", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const school_udise = req.school_udise;

    const { std, term, subjects } = req.body;

    if (!std || !term || !subjects || subjects.length === 0) {
      return res.status(400).json({
        success: false,
        error: "std, term, and subjects array are required",
      });
    }

    console.log(`💾 Bulk saving weightage configs: school=${school_udise}, std=${std}, term=${term}`);

    let successCount = 0;

    for (const subjectConfig of subjects) {
      const {
        subject,
        a1_max, a2_max, a3_max, a4_max, a5_max, a6_max, a7_max, a8_max,
        formative_total_max,
        written_max, practical_max, oral_max,
        summative_total_max,
        grand_total_max,
      } = subjectConfig;

      const academic_year = req.app.locals.academicYear || '';

      await db.query(
        `INSERT INTO weightage_config 
         (school_udise, std, subject, term, academic_year,
          a1_max, a2_max, a3_max, a4_max, a5_max, a6_max, a7_max, a8_max, formative_total_max,
          written_max, practical_max, oral_max, summative_total_max, grand_total_max)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          a1_max = VALUES(a1_max),
          a2_max = VALUES(a2_max),
          a3_max = VALUES(a3_max),
          a4_max = VALUES(a4_max),
          a5_max = VALUES(a5_max),
          a6_max = VALUES(a6_max),
          a7_max = VALUES(a7_max),
          a8_max = VALUES(a8_max),
          formative_total_max = VALUES(formative_total_max),
          written_max = VALUES(written_max),
          practical_max = VALUES(practical_max),
          oral_max = VALUES(oral_max),
          summative_total_max = VALUES(summative_total_max),
          grand_total_max = VALUES(grand_total_max),
          updated_at = NOW()`,
        [
          school_udise, parseInt(std), subject, term, academic_year,
          a1_max, a2_max, a3_max, a4_max, a5_max, a6_max, a7_max, a8_max,
          formative_total_max,
          written_max, practical_max, oral_max,
          summative_total_max,
          grand_total_max,
        ]
      );

      successCount++;
    }

    console.log(`✅ Bulk save completed: ${successCount} subjects saved`);

    res.json({
      success: true,
      message: `${successCount} विषयांचा भारांश यशस्वीरित्या जतन केला`,
      count: successCount,
    });

  } catch (err) {
    console.error("❌ Error in bulk save:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/weightage/reset
 * Query: ?std=1&subject=मराठी&term=first
 * Reset to default values (delete custom config)
 */
router.delete("/reset", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const school_udise = req.school_udise;

    const { std, subject, term } = req.query;
    const academic_year = req.app.locals.academicYear || '';

    if (!std || !subject || !term) {
      return res.status(400).json({
        success: false,
        error: "std, subject, and term are required",
      });
    }

    console.log(`🔄 Resetting weightage config: school=${school_udise}, std=${std}, subject=${subject}, term=${term}`);

    await db.query(
      `DELETE FROM weightage_config 
       WHERE school_udise = ? AND std = ? AND subject = ? AND term = ? AND academic_year = ?`,
      [school_udise, parseInt(std), subject, term, academic_year]
    );

    console.log(`✅ Weightage config reset to defaults`);

    res.json({
      success: true,
      message: "भारांश मूळ स्थितीत आणला",
    });

  } catch (err) {
    console.error("❌ Error resetting weightage config:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
