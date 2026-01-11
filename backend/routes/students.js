const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { verifyToken } = require("../middleware/authMiddleware");
const { setSchoolContext, requireSchool } = require("../middleware/schoolContext");

// ================= MULTER CONFIGURATION =================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = "uploads/students";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "student-" + uniqueSuffix + path.extname(file.originalname));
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
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: fileFilter,
});

// ================= HELPER: FORMAT DATE WITHOUT TIMEZONE ISSUES =================
function formatDateForInput(dateValue) {
  if (!dateValue) return null;

  // If already a string in YYYY-MM-DD format, return as is
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return dateValue;
  }

  // If it's a string like "2015-05-15T00:00:00.000Z", extract date part
  if (typeof dateValue === 'string' && dateValue.includes('T')) {
    return dateValue.split('T')[0];
  }

  // For Date objects, format manually to avoid timezone issues
  const date = new Date(dateValue);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Require authentication for student operations and set school context
router.use(verifyToken, setSchoolContext);

// ================= GET NEXT ROLL/REGISTER NUMBERS =================
router.get("/next-numbers", async (req, res) => {
  try {
    const { std } = req.query;
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const schoolFilter = req.school_udise ? ' AND school_udise = ?' : '';
    const schoolParams = req.school_udise ? [req.school_udise] : [];

    const [rollRows] = await db.query(
      "SELECT MAX(exam_no) as max_roll FROM students WHERE eyatta = ?" + schoolFilter,
      [std, ...schoolParams]
    );

    const [regRows] = await db.query(
      "SELECT MAX(register_no) as max_reg FROM students WHERE eyatta = ?" + schoolFilter,
      [std, ...schoolParams]
    );

    const next_roll = (rollRows[0].max_roll || 0) + 1;
    const next_reg = (regRows[0].max_reg || 0) + 1;

    res.json({ next_roll, next_reg });
  } catch (err) {
    console.error("Error fetching next numbers:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= CHECK SINGLE STUDENT =================
router.get("/single", async (req, res) => {
  try {
    const { std, roll } = req.query;
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const schoolFilter = req.school_udise ? ' AND school_udise = ?' : '';
    const params = [std, roll];
    if (req.school_udise) params.push(req.school_udise);

    const [rows] = await db.query(
      `SELECT * FROM students WHERE eyatta = ? AND exam_no = ?${schoolFilter}`,
      params
    );

    if (rows.length > 0) {
      const student = rows[0];

      // ✅ FIX: Format dates WITHOUT timezone conversion
      if (student.dob) {
        student.dob = formatDateForInput(student.dob);
      }

      if (student.admission_date) {
        student.admission_date = formatDateForInput(student.admission_date);
      }

      console.log('📅 Formatted dates:', {
        dob: student.dob,
        admission_date: student.admission_date
      });

      res.json({
        found: true,
        data: student,
        photo_url: student.photo ? `/uploads/students/${student.photo}` : null,
      });
    } else {
      res.json({ found: false });
    }
  } catch (err) {
    console.error("Error checking student:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= GET ALL STUDENTS =================
router.get("/", async (req, res) => {
  try {
    const db = req.app.locals.db;
    const academicYear = req.app.locals.academicYear;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const { eyatta, division } = req.query;
    let query = "SELECT * FROM students";
    let params = [];

    if (eyatta) {
      query += " WHERE eyatta = ?";
      params.push(eyatta);

      if (division) {
        query += " AND division = ?";
        params.push(division);
      }
    }

    // Enforce school filter for authenticated user
    if (req.school_udise) {
      if (query.includes('WHERE')) {
        query += " AND school_udise = ?";
      } else {
        query += " WHERE school_udise = ?";
      }
      params.push(req.school_udise);
    }

    query += " ORDER BY eyatta ASC, exam_no ASC";

    const [rows] = await db.query(query, params);

    // ✅ FIX: Format dates WITHOUT timezone conversion
    const formattedStudents = rows.map(student => {
      if (student.dob) {
        student.dob = formatDateForInput(student.dob);
      }

      if (student.admission_date) {
        student.admission_date = formatDateForInput(student.admission_date);
      }

      return student;
    });

    res.json({
      success: true,
      count: formattedStudents.length,
      academicYear: academicYear,
      students: formattedStudents,
    });
  } catch (err) {
    console.error("Error fetching students:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= GET STUDENT BY ID =================
router.get("/:id", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const params = [req.params.id];
    let idQuery = "SELECT * FROM students WHERE id = ?";
    if (req.school_udise) {
      idQuery += " AND school_udise = ?";
      params.push(req.school_udise);
    }

    const [rows] = await db.query(idQuery, params);

    if (rows.length > 0) {
      const student = rows[0];

      // ✅ FIX: Format dates
      if (student.dob) {
        student.dob = formatDateForInput(student.dob);
      }

      if (student.admission_date) {
        student.admission_date = formatDateForInput(student.admission_date);
      }

      res.json({
        success: true,
        student: student,
      });
    } else {
      res.status(404).json({ error: "Student not found" });
    }
  } catch (err) {
    console.error("Error fetching student:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= ADD/UPDATE STUDENT =================
router.post("/", upload.single("photo"), async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const studentData = { ...req.body };

    // ✅ LOG THE DATA BEING SAVED
    console.log('📝 Saving student data:', {
      name: studentData.student_name,
      eyatta: studentData.eyatta,
      exam_no: studentData.exam_no,
      dob: studentData.dob,
      admission_date: studentData.admission_date
    });

    // Handle photo upload
    if (req.file) {
      studentData.photo = req.file.filename;
    }

    // Ensure student belongs to authenticated user's school
    if (req.school_udise) {
      studentData.school_udise = req.school_udise;
    }

    // Check if student exists (within the same school if applicable)
    const selectParams = [studentData.eyatta, studentData.exam_no];
    let selectQuery = "SELECT * FROM students WHERE eyatta = ? AND exam_no = ?";
    if (req.school_udise) {
      selectQuery += " AND school_udise = ?";
      selectParams.push(req.school_udise);
    }

    const [existing] = await db.query(selectQuery, selectParams);

    if (existing.length > 0) {
      // UPDATE existing student
      const studentId = existing[0].id;
      const oldPhoto = existing[0].photo;

      console.log(`✏️ Updating existing student ID: ${studentId}`);

      if (req.file && oldPhoto) {
        const oldPhotoPath = path.join(__dirname, "../uploads/students", oldPhoto);
        if (fs.existsSync(oldPhotoPath)) {
          fs.unlinkSync(oldPhotoPath);
        }
      }

      const fields = Object.keys(studentData)
        .filter((key) => key !== "id")
        .map((key) => `${key} = ?`);
      const values = Object.keys(studentData)
        .filter((key) => key !== "id")
        .map((key) => studentData[key]);

      const updateQuery = `UPDATE students SET ${fields.join(", ")} WHERE id = ?`;
      values.push(studentId);

      await db.query(updateQuery, values);

      console.log(`✅ Student updated successfully`);

      res.json({
        success: true,
        message: "Student updated successfully",
        studentId: studentId,
      });
    } else {
      // INSERT new student
      console.log('➕ Inserting new student');

      const fields = Object.keys(studentData).join(", ");
      const placeholders = Object.keys(studentData)
        .map(() => "?")
        .join(", ");
      const values = Object.values(studentData);

      const insertQuery = `INSERT INTO students (${fields}) VALUES (${placeholders})`;

      const [result] = await db.query(insertQuery, values);

      console.log(`✅ Student inserted with ID: ${result.insertId}`);

      res.json({
        success: true,
        message: "Student added successfully",
        studentId: result.insertId,
      });
    }
  } catch (err) {
    console.error("❌ Error saving student:", err);

    if (req.file) {
      const filePath = path.join(__dirname, "../uploads/students", req.file.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.status(500).json({ error: err.message });
  }
});

// ================= UPDATE STUDENT =================
router.put("/:id", upload.single("photo"), async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const studentId = req.params.id;
    const studentData = { ...req.body };

    // Fetch existing student ensuring it belongs to the same school
    const params = [studentId];
    let fetchQuery = "SELECT * FROM students WHERE id = ?";
    if (req.school_udise) {
      fetchQuery += " AND school_udise = ?";
      params.push(req.school_udise);
    }

    const [existing] = await db.query(fetchQuery, params);

    if (existing.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    const oldPhoto = existing[0].photo;

    if (req.file) {
      studentData.photo = req.file.filename;

      if (oldPhoto) {
        const oldPhotoPath = path.join(__dirname, "../uploads/students", oldPhoto);
        if (fs.existsSync(oldPhotoPath)) {
          fs.unlinkSync(oldPhotoPath);
        }
      }
    }

    // Ensure school_udise cannot be changed to another school
    if (req.school_udise) {
      studentData.school_udise = req.school_udise;
    }

    const fields = Object.keys(studentData).map((key) => `${key} = ?`);
    const values = Object.values(studentData);
    values.push(studentId);

    const updateQuery = `UPDATE students SET ${fields.join(", ")} WHERE id = ?`;
    await db.query(updateQuery, values);

    res.json({
      success: true,
      message: "Student updated successfully",
    });
  } catch (err) {
    console.error("Error updating student:", err);

    if (req.file) {
      const filePath = path.join(__dirname, "../uploads/students", req.file.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.status(500).json({ error: err.message });
  }
});

// ================= DELETE STUDENT =================
router.delete("/:id", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({ error: "Database not initialized" });
    }

    const params = [req.params.id];
    let delQuery = "SELECT * FROM students WHERE id = ?";
    if (req.school_udise) {
      delQuery += " AND school_udise = ?";
      params.push(req.school_udise);
    }

    const [existing] = await db.query(delQuery, params);

    if (existing.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    const photo = existing[0].photo;

    // Delete only within the same school context
    const deleteParams = [req.params.id];
    let deleteQuery = "DELETE FROM students WHERE id = ?";
    if (req.school_udise) {
      deleteQuery += " AND school_udise = ?";
      deleteParams.push(req.school_udise);
    }

    await db.query(deleteQuery, deleteParams);

    if (photo) {
      const photoPath = path.join(__dirname, "../uploads/students", photo);
      if (fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
    }

    res.json({
      success: true,
      message: "Student deleted successfully",
    });
  } catch (err) {
    console.error("Error deleting student:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================= GET STUDENT FOR CCE ENTRY =================
router.get("/cce-entry", async (req, res) => {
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

    console.log(`📥 CCE Entry API called - std: "${std}", roll: "${rollNumber}"`);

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

    // Query the database (restrict to school)
    const cceParams = [eyatta, examNo];
    let cceQuery = `SELECT id, exam_no, student_name, eyatta, division, photo 
       FROM students 
       WHERE eyatta = ? AND exam_no = ?`;
    if (req.school_udise) {
      cceQuery += " AND school_udise = ?";
      cceParams.push(req.school_udise);
    }
    cceQuery += " LIMIT 1";

    const [rows] = await db.query(cceQuery, cceParams);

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
      const checkParams = [eyatta];
      let checkQuery = `SELECT COUNT(*) as count, MIN(exam_no) as min_exam, MAX(exam_no) as max_exam FROM students WHERE eyatta = ?`;
      if (req.school_udise) {
        checkQuery += " AND school_udise = ?";
        checkParams.push(req.school_udise);
      }
      const [checkRows] = await db.query(checkQuery, checkParams);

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
    console.error("❌ CCE Entry API Error:", err);
    console.error("Error stack:", err.stack);
    return res.status(500).json({
      success: false,
      error: err.message || "Internal server error"
    });
  }
});

// ================= GET STUDENT BY ROLL NUMBER =================
router.get("/by-roll", async (req, res) => {
  try {
    const db = req.app.locals.db;

    if (!db) {
      return res.status(500).json({
        success: false,
        error: "Database not initialized"
      });
    }

    const { std, exam_no } = req.query;

    console.log(`📥 API /by-roll called with std=${std}, exam_no=${exam_no}`);

    if (!std || !exam_no) {
      return res.status(400).json({
        success: false,
        error: "std and exam_no are required"
      });
    }

    // Convert to integers to match database column types
    const eyatta = parseInt(std, 10);
    const examNo = parseInt(exam_no, 10);

    if (isNaN(eyatta) || isNaN(examNo)) {
      return res.status(400).json({
        success: false,
        error: "std and exam_no must be valid numbers"
      });
    }

    // Use 'eyatta' column for students table
    console.log(`🔍 Executing query: SELECT * FROM students WHERE eyatta = ${eyatta} AND exam_no = ${examNo}`);

    const byParams = [eyatta, examNo];
    let byQuery = `SELECT * FROM students WHERE eyatta = ? AND exam_no = ?`;
    if (req.school_udise) {
      byQuery += " AND school_udise = ?";
      byParams.push(req.school_udise);
    }

    const [rows] = await db.query(byQuery, byParams);

    console.log("📊 Query executed, rows found:", rows.length);

    // Debug: Check if any students exist with this eyatta
    if (rows.length === 0) {
      const checkParams = [eyatta];
      let checkQuery = `SELECT COUNT(*) as count, MIN(exam_no) as min_exam, MAX(exam_no) as max_exam FROM students WHERE eyatta = ?`;
      if (req.school_udise) {
        checkQuery += " AND school_udise = ?";
        checkParams.push(req.school_udise);
      }
      const [checkRows] = await db.query(checkQuery, checkParams);
      console.log(`📊 Debug: Total students with eyatta=${eyatta}: ${checkRows[0].count}, exam_no range: ${checkRows[0].min_exam} - ${checkRows[0].max_exam}`);
    }

    if (rows.length > 0) {
      const student = rows[0];
      console.log("✅ Student found!");
      console.log("✅ Student ID:", student.id);
      console.log("✅ Student Name:", student.student_name);
      console.log("✅ Student eyatta:", student.eyatta);
      console.log("✅ Student exam_no:", student.exam_no);

      res.json({
        success: true,
        student: student
      });
    } else {
      console.log("❌ No student found with eyatta=" + eyatta + " and exam_no=" + examNo);
      res.json({
        success: false,
        error: "Student not found"
      });
    }

  } catch (err) {
    console.error("❌ Error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});



module.exports = router;
