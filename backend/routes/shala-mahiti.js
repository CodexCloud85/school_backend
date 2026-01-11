const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// ================= MULTER CONFIGURATION FOR LOGOS =================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = "uploads/logos";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error("Only image files are allowed!"));
  }
};

const upload = multer({
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: fileFilter,
});

// ================= GET SCHOOL INFO =================
router.get("/", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    console.log("📥 Fetching school information for school_udise:", req.school_udise);

    const [rows] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);

    if (rows.length > 0) {
      console.log("✅ School information found for udise", req.school_udise);
      res.json({ success: true, data: rows[0] });
    } else {
      console.log("ℹ️ No school information found for udise", req.school_udise);
      res.json({ success: true, data: null, message: "No school information found for this school" });
    }
  } catch (err) {
    console.error("❌ Error fetching school info:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= SAVE/UPDATE SCHOOL INFO =================
router.post("/", upload.fields([
  { name: 'school_logo', maxCount: 1 },
  { name: 'saraswati_logo', maxCount: 1 }
]), async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const shalaData = { ...req.body };

    console.log("📝 Saving school information...");

    // Handle logo uploads
    if (req.files) {
      if (req.files.school_logo) {
        shalaData.school_logo = req.files.school_logo[0].filename;
        console.log("📸 School logo uploaded:", shalaData.school_logo);
      }
      if (req.files.saraswati_logo) {
        shalaData.saraswati_logo = req.files.saraswati_logo[0].filename;
        console.log("📸 Saraswati logo uploaded:", shalaData.saraswati_logo);
      }
    }

    // Check if record exists for this school
    const [existing] = await db.query("SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1", [req.school_udise]);

    if (existing.length > 0) {
      // UPDATE existing record
      const oldId = existing[0].id;
      const oldSchoolLogo = existing[0].school_logo;
      const oldSaraswatiLogo = existing[0].saraswati_logo;

      console.log("✏️ Updating existing school info with ID:", oldId);

      // Delete old logos if new ones uploaded
      if (req.files && req.files.school_logo && oldSchoolLogo) {
        const oldPath = path.join(__dirname, "../uploads/logos", oldSchoolLogo);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
          console.log("🗑️ Deleted old school logo");
        }
      }

      if (req.files && req.files.saraswati_logo && oldSaraswatiLogo) {
        const oldPath = path.join(__dirname, "../uploads/logos", oldSaraswatiLogo);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
          console.log("🗑️ Deleted old Saraswati logo");
        }
      }

      // Build UPDATE query dynamically
      const fields = Object.keys(shalaData)
        .filter(key => key !== 'id')
        .map(key => `${key} = ?`);
      const values = Object.keys(shalaData)
        .filter(key => key !== 'id')
        .map(key => shalaData[key] || null);

      // ensure school_udise stays set
      if (req.school_udise) {
        if (!fields.includes('school_udise = ?')) {
          fields.push('school_udise = ?');
          values.push(req.school_udise);
        }
      }

      const updateQuery = `UPDATE shala_mahiti SET ${fields.join(", ")} WHERE id = ?`;
      values.push(oldId);

      await db.query(updateQuery, values);

      console.log("✅ School info updated successfully");

      res.json({
        success: true,
        message: "School information updated successfully",
        id: oldId
      });
    } else {
      // INSERT new record for this school
      console.log("➕ Inserting new school info for udise:", req.school_udise);

      // ensure school_udise is present
      shalaData.school_udise = req.school_udise || shalaData.udise || null;

      const fields = Object.keys(shalaData).join(", ");
      const placeholders = Object.keys(shalaData).map(() => "?").join(", ");
      const values = Object.values(shalaData).map(val => val || null);

      const insertQuery = `INSERT INTO shala_mahiti (${fields}) VALUES (${placeholders})`;
      const [result] = await db.query(insertQuery, values);

      console.log("✅ School info inserted successfully with ID:", result.insertId);

      res.json({ success: true, message: "School information saved successfully", id: result.insertId });
    }
  } catch (err) {
    console.error("❌ Error saving school info:", err);

    // Delete uploaded files if database operation failed
    if (req.files) {
      if (req.files.school_logo) {
        const filePath = path.join(__dirname, "../uploads/logos", req.files.school_logo[0].filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log("🗑️ Cleaned up school logo after error");
        }
      }
      if (req.files.saraswati_logo) {
        const filePath = path.join(__dirname, "../uploads/logos", req.files.saraswati_logo[0].filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log("🗑️ Cleaned up Saraswati logo after error");
        }
      }
    }

    res.status(500).json({ error: err.message });
  }
});

// ================= DELETE SCHOOL INFO (OPTIONAL) =================
router.delete("/", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    console.log("🗑️ Deleting school information...");

    // Get existing logos to delete files
    const [existing] = await db.query("SELECT * FROM shala_mahiti LIMIT 1");

    if (existing.length > 0) {
      const schoolLogo = existing[0].school_logo;
      const saraswatiLogo = existing[0].saraswati_logo;

      // Delete from database
      await db.query("DELETE FROM shala_mahiti WHERE id = ?", [existing[0].id]);

      // Delete logo files
      if (schoolLogo) {
        const logoPath = path.join(__dirname, "../uploads/logos", schoolLogo);
        if (fs.existsSync(logoPath)) {
          fs.unlinkSync(logoPath);
        }
      }

      if (saraswatiLogo) {
        const logoPath = path.join(__dirname, "../uploads/logos", saraswatiLogo);
        if (fs.existsSync(logoPath)) {
          fs.unlinkSync(logoPath);
        }
      }

      console.log("✅ School info deleted successfully");

      res.json({
        success: true,
        message: "School information deleted successfully"
      });
    } else {
      res.status(404).json({ error: "No school information found" });
    }
  } catch (err) {
    console.error("❌ Error deleting school info:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
