// backend/config/schema.js

async function initializeSchema(db) {
  console.log("📦 Ensuring all tables exist with multi-tenant support...");

  // ===== USERS TABLE (Authentication) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(100) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      full_name VARCHAR(100) NOT NULL,
      school_name VARCHAR(255) NOT NULL,
      role ENUM('admin', 'teacher', 'principal') DEFAULT 'teacher',
      phone VARCHAR(15),
      district VARCHAR(100),
      block VARCHAR(100),
      state VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      last_login TIMESTAMP NULL,
      is_active BOOLEAN DEFAULT TRUE,
      INDEX idx_school_udise (school_udise),
      INDEX idx_username (username)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== SCHOOLS MASTER TABLE =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS schools (
      id INT AUTO_INCREMENT PRIMARY KEY,
      udise_code VARCHAR(11) UNIQUE NOT NULL,
      school_name VARCHAR(255) NOT NULL,
      school_name_marathi VARCHAR(255),
      district VARCHAR(100),
      block VARCHAR(100),
      state VARCHAR(100),
      pincode VARCHAR(6),
      email VARCHAR(100),
      phone VARCHAR(15),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_udise (udise_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== STUDENTS (with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS students (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      exam_no INT NOT NULL,
      register_no INT,
      student_name VARCHAR(100),
      gender VARCHAR(20),
      eyatta INT,
      division VARCHAR(10),
      student_uid VARCHAR(50),
      aadhar VARCHAR(20),
      father_name VARCHAR(100),
      mother_name VARCHAR(100),
      father_occupation VARCHAR(100),
      mother_occupation VARCHAR(100),
      mother_tongue VARCHAR(50),
      religion VARCHAR(50),
      caste VARCHAR(50),
      caste_category VARCHAR(50),
      address TEXT,
      dob DATE,
      age INT,
      admission_date DATE,
      weight_term1 INT,
      height_term1 INT,
      weight_term2 INT,
      height_term2 INT,
      photo VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      INDEX idx_school_exam_no (school_udise, exam_no),
      INDEX idx_school_eyatta (school_udise, eyatta),
      UNIQUE KEY uniq_roll (school_udise, eyatta, exam_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== ATTENDANCE STUDENTS (with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS attendance_students (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      exam_no INT NOT NULL,
      std INT NOT NULL,
      year VARCHAR(20) NOT NULL,
      jun INT DEFAULT 0, 
      jul INT DEFAULT 0, 
      aug INT DEFAULT 0,
      sep INT DEFAULT 0, 
      oct INT DEFAULT 0, 
      nov INT DEFAULT 0,
      decm INT DEFAULT 0, 
      jan INT DEFAULT 0, 
      feb INT DEFAULT 0,
      mar INT DEFAULT 0, 
      apr INT DEFAULT 0, 
      may INT DEFAULT 0,
      total INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      INDEX idx_school_exam (school_udise, exam_no, std),
      UNIQUE KEY uniq_attendance (school_udise, exam_no, std, year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== ATTENDANCE YEAR DAYS (with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS attendance_year_days (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      academic_year VARCHAR(20) NOT NULL,
      std INT NOT NULL,
      jun INT DEFAULT 0, 
      jul INT DEFAULT 0, 
      aug INT DEFAULT 0,
      sep INT DEFAULT 0, 
      oct INT DEFAULT 0, 
      nov INT DEFAULT 0,
      decm INT DEFAULT 0, 
      jan INT DEFAULT 0, 
      feb INT DEFAULT 0,
      mar INT DEFAULT 0, 
      apr INT DEFAULT 0, 
      may INT DEFAULT 0,
      total INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      UNIQUE KEY uniq_year_days (school_udise, academic_year, std)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== CCE MARKS (with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS cce_marks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      exam_no INT NOT NULL,
      std INT NOT NULL,
      subject VARCHAR(50) NOT NULL,
      term ENUM('first','second') NOT NULL,
      a1 INT DEFAULT 0, 
      a2 INT DEFAULT 0, 
      a3 INT DEFAULT 0, 
      a4 INT DEFAULT 0,
      a5 INT DEFAULT 0, 
      a6 INT DEFAULT 0, 
      a7 INT DEFAULT 0, 
      a8 INT DEFAULT 0,
      formative_total INT DEFAULT 0,
      written INT DEFAULT 0,
      practical INT DEFAULT 0,
      oral INT DEFAULT 0,
      summative_total INT DEFAULT 0,
      grand_total INT DEFAULT 0,
      percentage DECIMAL(5,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      INDEX idx_school_exam (school_udise, exam_no, std),
      UNIQUE KEY uniq_cce (school_udise, exam_no, std, subject, term)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== CCE ENTRY (Consolidated marks with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS cce_entry (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      std INT NOT NULL,
      roll_no INT NOT NULL,
      term ENUM('first', 'second') NOT NULL,
      academic_year VARCHAR(10) NOT NULL,
      marathi_fa_total DECIMAL(5,2) DEFAULT 0,
      marathi_sa_total DECIMAL(5,2) DEFAULT 0,
      marathi_total DECIMAL(5,2) DEFAULT 0,
      marathi_percentage DECIMAL(5,2) DEFAULT 0,
      english_fa_total DECIMAL(5,2) DEFAULT 0,
      english_sa_total DECIMAL(5,2) DEFAULT 0,
      english_total DECIMAL(5,2) DEFAULT 0,
      english_percentage DECIMAL(5,2) DEFAULT 0,
      maths_fa_total DECIMAL(5,2) DEFAULT 0,
      maths_sa_total DECIMAL(5,2) DEFAULT 0,
      maths_total DECIMAL(5,2) DEFAULT 0,
      maths_percentage DECIMAL(5,2) DEFAULT 0,
      evs_fa_total DECIMAL(5,2) DEFAULT 0,
      evs_sa_total DECIMAL(5,2) DEFAULT 0,
      evs_total DECIMAL(5,2) DEFAULT 0,
      evs_percentage DECIMAL(5,2) DEFAULT 0,
      art_total DECIMAL(5,2) DEFAULT 0,
      art_percentage DECIMAL(5,2) DEFAULT 0,
      work_exp_total DECIMAL(5,2) DEFAULT 0,
      work_exp_percentage DECIMAL(5,2) DEFAULT 0,
      phy_health_total DECIMAL(5,2) DEFAULT 0,
      phy_health_percentage DECIMAL(5,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      INDEX idx_school_std_term (school_udise, std, term),
      INDEX idx_school_roll (school_udise, roll_no),
      UNIQUE KEY unique_entry (school_udise, std, roll_no, term, academic_year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ===== WEIGHTAGE CONFIG (भारांश निश्चिती) - year-aware =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS weightage_config (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      std INT NOT NULL,
      subject VARCHAR(50) NOT NULL,
      term ENUM('first', 'second') NOT NULL,
      academic_year VARCHAR(20) NOT NULL,
      
      -- Formative Assessment Components (आकारिक मूल्यांकन)
      a1_max INT DEFAULT 0 COMMENT 'दैनंदिन निरीक्षण',
      a2_max INT DEFAULT 0 COMMENT 'तोंडी काम',
      a3_max INT DEFAULT 0 COMMENT 'प्रात्यक्षिके',
      a4_max INT DEFAULT 0 COMMENT 'उपक्रम',
      a5_max INT DEFAULT 0 COMMENT 'प्रकल्प',
      a6_max INT DEFAULT 0 COMMENT 'चाचणी',
      a7_max INT DEFAULT 0 COMMENT 'स्वाध्याय',
      a8_max INT DEFAULT 0 COMMENT 'इतर',
      formative_total_max INT DEFAULT 0,
      
      -- Summative Assessment Components (संकलित मूल्यांकन)
      written_max INT DEFAULT 0 COMMENT 'लेखी',
      practical_max INT DEFAULT 0 COMMENT 'प्रात्यक्षिक',
      oral_max INT DEFAULT 0 COMMENT 'तोंडी',
      summative_total_max INT DEFAULT 0,
      
      -- Grand Total
      grand_total_max INT DEFAULT 0,
      
      -- Metadata
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      
      INDEX idx_school (school_udise),
      INDEX idx_std_subject (std, subject),
      INDEX idx_academic_year (academic_year),
      UNIQUE KEY unique_weightage (school_udise, std, subject, term, academic_year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  console.log("✅ weightage_config table created");

  // ===== VARNANATMAK NONDI (with school_udise) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS varnanatmak_nondi (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) NOT NULL,
      roll_no INT NOT NULL,
      std INT NOT NULL,
      term ENUM('first','second') NOT NULL,
      marathi TEXT,
      marathi_1 TEXT,
      marathi_2 TEXT,
      marathi_3 TEXT,
      english TEXT,
      english_1 TEXT,
      english_2 TEXT,
      english_3 TEXT,
      maths TEXT,
      maths_1 TEXT,
      maths_2 TEXT,
      maths_3 TEXT,
      evs TEXT,
      evs_1 TEXT,
      evs_2 TEXT,
      evs_3 TEXT,
      art TEXT,
      art_1 TEXT,
      art_2 TEXT,
      art_3 TEXT,
      work_exp TEXT,
      work_exp_1 TEXT,
      work_exp_2 TEXT,
      work_exp_3 TEXT,
      phy_health TEXT,
      phy_health_1 TEXT,
      phy_health_2 TEXT,
      phy_health_3 TEXT,
      vishesh_pragati TEXT,
      vishesh_pragati_1 TEXT,
      vishesh_pragati_2 TEXT,
      vishesh_pragati_3 TEXT,
      avad_chhand TEXT,
      avad_chhand_1 TEXT,
      avad_chhand_2 TEXT,
      avad_chhand_3 TEXT,
      avashyak_sudharana TEXT,
      avashyak_sudharana_1 TEXT,
      avashyak_sudharana_2 TEXT,
      avashyak_sudharana_3 TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school (school_udise),
      UNIQUE KEY uniq_varnanatmak (school_udise, roll_no, std, term)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Ensure new per-part columns exist for older DBs
  async function ensureVarnanatmakColumns(db) {
    try {
      const expected = [
        'marathi_1','marathi_2','marathi_3',
        'english_1','english_2','english_3',
        'maths_1','maths_2','maths_3',
        'evs_1','evs_2','evs_3',
        'art_1','art_2','art_3',
        'work_exp_1','work_exp_2','work_exp_3',
        'phy_health_1','phy_health_2','phy_health_3',
        'vishesh_pragati_1','vishesh_pragati_2','vishesh_pragati_3',
        'avad_chhand_1','avad_chhand_2','avad_chhand_3',
        'avashyak_sudharana_1','avashyak_sudharana_2','avashyak_sudharana_3'
      ];

      const [cols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'varnanatmak_nondi'
      `);
      const existing = cols.map(c => c.COLUMN_NAME);

      for (const col of expected) {
        if (!existing.includes(col)) {
          console.log(`➕ Adding column ${col} to varnanatmak_nondi`);
          await db.query(`ALTER TABLE varnanatmak_nondi ADD COLUMN ${col} TEXT`);
        }
      }
      console.log('✅ varnanatmak_nondi per-part columns ensured');
    } catch (err) {
      console.warn('⚠️ ensureVarnanatmakColumns warning:', err.message);
    }
  }

  // ===== SHALA MAHITI (with school_udise as unique key) =====
  await db.query(`
    CREATE TABLE IF NOT EXISTS shala_mahiti (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_udise VARCHAR(11) UNIQUE NOT NULL,
      management_name VARCHAR(150) DEFAULT NULL,
      school_name VARCHAR(200) DEFAULT NULL,
      school_name_marathi VARCHAR(200) DEFAULT NULL,
      kendra VARCHAR(100) DEFAULT NULL,
      taluka VARCHAR(100) DEFAULT NULL,
      district VARCHAR(100) DEFAULT NULL,
      address TEXT,
      udise VARCHAR(20) DEFAULT NULL,
      medium VARCHAR(50) DEFAULT NULL,
      teacher_1 VARCHAR(100) DEFAULT NULL,
      teacher_2 VARCHAR(100) DEFAULT NULL,
      teacher_3 VARCHAR(100) DEFAULT NULL,
      teacher_4 VARCHAR(100) DEFAULT NULL,
      teacher_5 VARCHAR(100) DEFAULT NULL,
      teacher_6 VARCHAR(100) DEFAULT NULL,
      teacher_7 VARCHAR(100) DEFAULT NULL,
      classes VARCHAR(20) DEFAULT NULL,
      division VARCHAR(50) DEFAULT NULL,
      tukdi VARCHAR(50) DEFAULT NULL,
      headmaster VARCHAR(100) DEFAULT NULL,
      mobile VARCHAR(15) DEFAULT NULL,
      email VARCHAR(100) DEFAULT NULL,
      result_date DATE DEFAULT NULL,
      previous_year_start DATE DEFAULT NULL,
      cluster_head VARCHAR(100) DEFAULT NULL,
      education_officer VARCHAR(100) DEFAULT NULL,
      block_officer VARCHAR(100) DEFAULT NULL,
      school_logo VARCHAR(200) DEFAULT NULL,
      saraswati_logo VARCHAR(200) DEFAULT NULL,
      shala_logo VARCHAR(200) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_school_udise (school_udise)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ✅ Migrate existing tables to add school_udise column
  await migrateExistingTables(db);

  // ✅ Ensure every user table has school_udise column (safety net)
  await ensureSchoolUdiseOnAllTables(db);

  // ✅ Ensure students unique index includes school_udise
  await adjustStudentsUniqueIndex(db);

  // ✅ Ensure attendance_students primary/unique keys include school_udise
  await adjustAttendanceIndexes(db);

  // ✅ Ensure attendance_year_days unique index includes school_udise (avoid primary on year+std)
  await adjustAttendanceYearDaysIndex(db);

  // ✅ Ensure cce_marks unique index includes school_udise
  await adjustCceMarksIndex(db);

  // ✅ Ensure varnanatmak_nondi indexes include school_udise and primary uses id
  await adjustVarnanatmakIndex(db);

  // ✅ Ensure per-part varnanatmak columns exist
  await ensureVarnanatmakColumns(db);

  // Optional: Remove old joined columns (DROP) if explicitly requested via env var
  async function removeOldVarnanatmakColumns(db) {
    try {
      if (process.env.REMOVE_OLD_VARNANATMAK !== '1') {
        console.log('ℹ️ Skipping removal of old varnanatmak joined columns (set REMOVE_OLD_VARNANATMAK=1 to enable)');
        return;
      }

      const oldCols = [
        'marathi','english','maths','evs','art','work_exp','phy_health',
        'vishesh_pragati','avad_chhand','avashyak_sudharana'
      ];

      const [cols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'varnanatmak_nondi'
      `);
      const existing = cols.map(c => c.COLUMN_NAME);

      for (const col of oldCols) {
        if (existing.includes(col)) {
          console.log(`➖ Dropping old column ${col} from varnanatmak_nondi`);
          try {
            await db.query(`ALTER TABLE varnanatmak_nondi DROP COLUMN ${col}`);
          } catch (err) {
            console.warn(`⚠️ Failed to drop column ${col}:`, err.message);
          }
        }
      }

      console.log('✅ Old varnanatmak joined columns removal completed');
    } catch (err) {
      console.error('❌ removeOldVarnanatmakColumns error:', err.message);
    }
  }

  // Run removal only if explicitly enabled via env var to avoid accidental data loss
  await removeOldVarnanatmakColumns(db);

  console.log("✅ All tables ensured with multi-tenant support");
}

// Ensure cce_marks unique index includes school_udise (avoid cross-school duplicates)
async function adjustCceMarksIndex(db) {
  try {
    console.log('🔧 Adjusting cce_marks uniq_cce index...');

    const [idxRows] = await db.query(`
      SELECT COLUMN_NAME, SEQ_IN_INDEX FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cce_marks' AND INDEX_NAME = 'uniq_cce' ORDER BY SEQ_IN_INDEX
    `);

    const idxCols = idxRows.map(r => r.COLUMN_NAME);

    const expected = ['school_udise','exam_no','std','subject','term'];

    const includesSchool = idxCols.length > 0 && idxCols[0] === 'school_udise';
    const matchesExpected = expected.every((c, i) => idxCols[i] === c);

    if (!matchesExpected) {
      console.log(`➖ Recreating uniq_cce index (current: ${idxCols.join(',') || 'none'}) to include school_udise`);
      try {
        await db.query("ALTER TABLE `cce_marks` DROP INDEX uniq_cce");
      } catch (dropErr) {
        // ignore if not present
      }

      try {
        await db.query("ALTER TABLE `cce_marks` ADD UNIQUE KEY uniq_cce (school_udise, exam_no, std, subject, term)");
        console.log('✅ Recreated uniq_cce including school_udise');
      } catch (createErr) {
        console.error('❌ Failed to create uniq_cce:', createErr.message);
      }
    } else {
      console.log('✅ uniq_cce already includes school_udise');
    }

  } catch (err) {
    console.error('⚠️ adjustCceMarksIndex warning:', err.message);
  }
}

// Ensure varnanatmak_nondi primary/indexes allow same std across different schools
async function adjustVarnanatmakIndex(db) {
  try {
    console.log('🔧 Adjusting varnanatmak_nondi indexes...');

    // Check PRIMARY key columns for varnanatmak_nondi
    const [pkRows] = await db.query(`
      SELECT COLUMN_NAME, ORDINAL_POSITION
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'varnanatmak_nondi' AND CONSTRAINT_NAME = 'PRIMARY'
      ORDER BY ORDINAL_POSITION
    `);

    const pkCols = pkRows.map(r => r.COLUMN_NAME);

    if (!(pkCols.length === 1 && pkCols[0] === 'id')) {
      console.log(`➖ Detected non-id PRIMARY key on varnanatmak_nondi (${pkCols.join(',')}). Replacing with id.`);
      try {
        await db.query('ALTER TABLE varnanatmak_nondi DROP PRIMARY KEY');
      } catch (dropErr) {
        console.warn('Could not drop PRIMARY key on varnanatmak_nondi (may not exist or be constrained):', dropErr.message);
      }

      // Ensure id column exists and set as primary
      const [colRows] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'varnanatmak_nondi' AND COLUMN_NAME = 'id'
      `);

      if (colRows.length === 0) {
        console.log('➕ Adding id column as primary key to varnanatmak_nondi');
        await db.query('ALTER TABLE varnanatmak_nondi ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST');
      } else {
        try {
          await db.query('ALTER TABLE varnanatmak_nondi MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT');
        } catch (modifyErr) {
          console.warn('Could not modify id column to AUTO_INCREMENT on varnanatmak_nondi:', modifyErr.message);
        }
        try {
          await db.query('ALTER TABLE varnanatmak_nondi ADD PRIMARY KEY (id)');
        } catch (pkErr) {
          console.warn('Could not add PRIMARY KEY on id for varnanatmak_nondi:', pkErr.message);
        }
      }
    } else {
      console.log('✅ varnanatmak_nondi PRIMARY key uses id or is fine');
    }

    // Ensure unique index `uniq_varnanatmak` includes school_udise
    const [idxRows] = await db.query(`
      SELECT COLUMN_NAME, SEQ_IN_INDEX FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'varnanatmak_nondi' AND INDEX_NAME = 'uniq_varnanatmak' ORDER BY SEQ_IN_INDEX
    `);

    const idxCols = idxRows.map(r => r.COLUMN_NAME);

    if (!(idxCols.length >= 4 && idxCols[0] === 'school_udise' && idxCols.includes('roll_no') && idxCols.includes('std') && idxCols.includes('term'))) {
      console.log(`➖ Recreating uniq_varnanatmak index (${idxCols.join(',') || 'none'}) to include school_udise`);
      try {
        await db.query("ALTER TABLE `varnanatmak_nondi` DROP INDEX uniq_varnanatmak");
      } catch (dropErr) {
        // ignore
      }
      try {
        await db.query("ALTER TABLE `varnanatmak_nondi` ADD UNIQUE KEY uniq_varnanatmak (school_udise, roll_no, std, term)");
        console.log('✅ Recreated uniq_varnanatmak including school_udise');
      } catch (createErr) {
        console.error('❌ Failed to create uniq_varnanatmak:', createErr.message);
      }
    } else {
      console.log('✅ uniq_varnanatmak already includes school_udise');
    }

  } catch (err) {
    console.error('⚠️ adjustVarnanatmakIndex warning:', err.message);
  }
}

// Ensure attendance_year_days primary/unique indexes allow same std across schools
async function adjustAttendanceYearDaysIndex(db) {
  try {
    console.log('🔧 Adjusting attendance_year_days indexes...');

    // Check PRIMARY key columns for attendance_year_days
    const [pkRows] = await db.query(`
      SELECT COLUMN_NAME, ORDINAL_POSITION
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_year_days' AND CONSTRAINT_NAME = 'PRIMARY'
      ORDER BY ORDINAL_POSITION
    `);

    const pkCols = pkRows.map(r => r.COLUMN_NAME);

    // If PRIMARY is composite (e.g., academic_year,std) instead of id, replace it
    if (!(pkCols.length === 1 && pkCols[0] === 'id')) {
      console.log(`➖ Detected non-id PRIMARY key on attendance_year_days (${pkCols.join(',')}). Replacing with id.`);
      try {
        await db.query('ALTER TABLE attendance_year_days DROP PRIMARY KEY');
      } catch (dropErr) {
        console.warn('Could not drop PRIMARY key on attendance_year_days (may not exist or be constrained):', dropErr.message);
      }

      // Ensure id column exists and set as primary
      const [colRows] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_year_days' AND COLUMN_NAME = 'id'
      `);

      if (colRows.length === 0) {
        console.log('➕ Adding id column as primary key to attendance_year_days');
        await db.query('ALTER TABLE attendance_year_days ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST');
      } else {
        try {
          await db.query('ALTER TABLE attendance_year_days MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT');
        } catch (modifyErr) {
          console.warn('Could not modify id column to AUTO_INCREMENT on attendance_year_days:', modifyErr.message);
        }
        try {
          await db.query('ALTER TABLE attendance_year_days ADD PRIMARY KEY (id)');
        } catch (pkErr) {
          console.warn('Could not add PRIMARY KEY on id for attendance_year_days:', pkErr.message);
        }
      }
    } else {
      console.log('✅ attendance_year_days PRIMARY key uses id or is fine');
    }

    // Ensure unique index `uniq_year_days` includes school_udise
    const [idxRows] = await db.query(`
      SELECT COLUMN_NAME, SEQ_IN_INDEX FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_year_days' AND INDEX_NAME = 'uniq_year_days' ORDER BY SEQ_IN_INDEX
    `);

    const idxCols = idxRows.map(r => r.COLUMN_NAME);

    if (!(idxCols.length >= 3 && idxCols[0] === 'school_udise' && idxCols.includes('academic_year') && idxCols.includes('std'))) {
      console.log(`➖ Recreating uniq_year_days index (${idxCols.join(',') || 'none'}) to include school_udise`);
      try {
        await db.query("ALTER TABLE `attendance_year_days` DROP INDEX uniq_year_days");
      } catch (dropErr) {
        // ignore
      }
      try {
        await db.query("ALTER TABLE `attendance_year_days` ADD UNIQUE KEY uniq_year_days (school_udise, academic_year, std)");
        console.log('✅ Recreated uniq_year_days including school_udise');
      } catch (createErr) {
        console.error('❌ Failed to create uniq_year_days:', createErr.message);
      }
    } else {
      console.log('✅ uniq_year_days already includes school_udise');
    }

  } catch (err) {
    console.error('⚠️ adjustAttendanceYearDaysIndex warning:', err.message);
  }
}

// Ensure attendance_students primary key and unique index include school_udise
async function adjustAttendanceIndexes(db) {
  try {
    console.log('🔧 Adjusting attendance_students primary/unique indexes...');

    // 1) Check PRIMARY key columns
    const [pkRows] = await db.query(`
      SELECT COLUMN_NAME, ORDINAL_POSITION
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_students' AND CONSTRAINT_NAME = 'PRIMARY'
      ORDER BY ORDINAL_POSITION
    `);

    const pkCols = pkRows.map(r => r.COLUMN_NAME);

    // If PRIMARY is not on `id` alone, replace it with `id` (if possible)
    if (!(pkCols.length === 1 && pkCols[0] === 'id')) {
      console.log(`➖ Detected non-id PRIMARY key (${pkCols.join(',')}). Replacing with id.`);

      // Drop existing primary key
      try {
        await db.query('ALTER TABLE attendance_students DROP PRIMARY KEY');
      } catch (dropErr) {
        console.warn('Could not drop PRIMARY key (may not exist or other constraint):', dropErr.message);
      }

      // Ensure id column exists and is auto-increment
      const [colRows] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_students' AND COLUMN_NAME = 'id'
      `);

      if (colRows.length === 0) {
        console.log('➕ Adding id column as primary key');
        await db.query('ALTER TABLE attendance_students ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST');
      } else {
        try {
          await db.query('ALTER TABLE attendance_students MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT');
        } catch (modifyErr) {
          console.warn('Could not modify id column to AUTO_INCREMENT:', modifyErr.message);
        }

        try {
          await db.query('ALTER TABLE attendance_students ADD PRIMARY KEY (id)');
        } catch (pkErr) {
          console.warn('Could not add PRIMARY KEY on id:', pkErr.message);
        }
      }
    } else {
      console.log('✅ attendance_students PRIMARY key already uses id');
    }

    // 2) Ensure unique index `uniq_attendance` includes school_udise
    const [idxRows] = await db.query(
      `SELECT COLUMN_NAME, SEQ_IN_INDEX FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_students' AND INDEX_NAME = 'uniq_attendance' ORDER BY SEQ_IN_INDEX`
    );

    const idxCols = idxRows.map(r => r.COLUMN_NAME);

    if (!(idxCols.length >= 4 && idxCols[0] === 'school_udise' && idxCols.includes('exam_no') && idxCols.includes('std') && idxCols.includes('year'))) {
      console.log(`➖ Recreating uniq_attendance index (${idxCols.join(',') || 'none'}) to include school_udise`);
      try {
        await db.query("ALTER TABLE `attendance_students` DROP INDEX IF EXISTS uniq_attendance");
      } catch (dropErr) {
        // MySQL doesn't support DROP INDEX IF EXISTS in older versions; ignore errors
      }

      try {
        await db.query("ALTER TABLE `attendance_students` ADD UNIQUE KEY uniq_attendance (school_udise, exam_no, std, year)");
        console.log('✅ Recreated uniq_attendance including school_udise');
      } catch (createErr) {
        console.error('❌ Failed to create uniq_attendance:', createErr.message);
      }
    } else {
      console.log('✅ uniq_attendance already includes school_udise');
    }

  } catch (err) {
    console.error('⚠️ adjustAttendanceIndexes warning:', err.message);
  }
}

// ✅ NEW FUNCTION: Migrate existing tables to add school_udise column
async function migrateExistingTables(db) {
  try {
    console.log("🔧 Migrating existing tables to add school_udise...");

    const tablesToMigrate = [
      'students',
      'attendance_students',
      'attendance_year_days',
      'cce_marks',
      'cce_entry',
      'varnanatmak_nondi'
    ];

    for (const table of tablesToMigrate) {
      // Check if table exists
      const [tableExists] = await db.query(`
        SELECT COUNT(*) as count
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME = ?
      `, [table]);

      if (tableExists[0].count === 0) {
        console.log(`⏭️ Table ${table} doesn't exist yet, will be created`);
        continue;
      }

      // Check if school_udise column exists
      const [columns] = await db.query(`
        SELECT COLUMN_NAME 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME = ?
        AND COLUMN_NAME = 'school_udise'
      `, [table]);

      if (columns.length === 0) {
        console.log(`➕ Adding school_udise column to ${table}`);
        
        // Add school_udise column (temporarily nullable for migration)
        await db.query(`
          ALTER TABLE ${table} 
          ADD COLUMN school_udise VARCHAR(11) DEFAULT NULL AFTER id
        `);

        // Add index
        await db.query(`
          ALTER TABLE ${table} 
          ADD INDEX idx_school_udise (school_udise)
        `);

        console.log(`✅ Added school_udise to ${table}`);
      }
    }

    // Migrate shala_mahiti table
    const [shalaMahitiExists] = await db.query(`
      SELECT COUNT(*) as count
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'shala_mahiti'
    `);

    if (shalaMahitiExists[0].count > 0) {
      await migrateShalaMahitiTable(db);
    }

    console.log("✅ Migration completed successfully");

  } catch (err) {
    console.error("⚠️ Migration warning:", err.message);
  }
}

// ✅ Migrate shala_mahiti table
async function migrateShalaMahitiTable(db) {
  try {
    console.log("🔧 Migrating shala_mahiti table...");

    // Get existing columns
    const [columns] = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'shala_mahiti'
    `);

    const existingColumns = columns.map(col => col.COLUMN_NAME);

    // Add school_udise if not exists
    if (!existingColumns.includes('school_udise')) {
      console.log("➕ Adding school_udise to shala_mahiti");
      await db.query(`
        ALTER TABLE shala_mahiti 
        ADD COLUMN school_udise VARCHAR(11) UNIQUE DEFAULT NULL AFTER id
      `);
    }

    // Add missing columns
    const requiredColumns = {
      'school_name_marathi': 'VARCHAR(200) DEFAULT NULL',
      'tukdi': 'VARCHAR(50) DEFAULT NULL',
      'teacher_6': 'VARCHAR(100) DEFAULT NULL',
      'teacher_7': 'VARCHAR(100) DEFAULT NULL',
      'shala_logo': 'VARCHAR(200) DEFAULT NULL',
      'created_at': 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
      'updated_at': 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
    };

    let columnsAdded = 0;

    for (const [columnName, columnDef] of Object.entries(requiredColumns)) {
      if (!existingColumns.includes(columnName)) {
        console.log(`➕ Adding missing column: ${columnName}`);
        await db.query(`ALTER TABLE shala_mahiti ADD COLUMN ${columnName} ${columnDef}`);
        columnsAdded++;
      }
    }

    if (columnsAdded > 0) {
      console.log(`✅ Added ${columnsAdded} missing column(s) to shala_mahiti`);
    } else {
      console.log("✅ shala_mahiti table structure is up to date");
    }

  } catch (err) {
    console.error("⚠️ shala_mahiti migration warning:", err.message);
  }
}

module.exports = { initializeSchema };

// Ensure school_udise exists on all non-system tables
async function ensureSchoolUdiseOnAllTables(db) {
  try {
    console.log('🔧 Ensuring school_udise exists on all tables...');

    const [tables] = await db.query(`
      SELECT TABLE_NAME
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_TYPE = 'BASE TABLE'
    `);

    for (const row of tables) {
      const table = row.TABLE_NAME;

      // Skip migrations table or other special tables if any
      if (['migrations'].includes(table)) continue;

      const [cols] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'school_udise'
      `, [table]);

      if (cols.length === 0) {
        console.log(`➕ Adding school_udise to table: ${table}`);
        await db.query("ALTER TABLE `" + table + "` ADD COLUMN school_udise VARCHAR(11) DEFAULT NULL");
        await db.query("ALTER TABLE `" + table + "` ADD INDEX idx_school_udise (school_udise)");
      }
    }

    console.log('✅ school_udise ensured on all tables');
  } catch (err) {
    console.error('⚠️ ensureSchoolUdiseOnAllTables warning:', err.message);
  }
}

// Ensure students.uniq_roll includes school_udise (to allow same roll across schools)
async function adjustStudentsUniqueIndex(db) {
  try {
    console.log('🔧 Adjusting students unique index to include school_udise...');

    // Get existing index columns for uniq_roll
    const [idxRows] = await db.query(
      `SELECT COLUMN_NAME, SEQ_IN_INDEX
       FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'students' AND INDEX_NAME = 'uniq_roll'
       ORDER BY SEQ_IN_INDEX`);

    const cols = idxRows.map(r => r.COLUMN_NAME);

    // If uniq_roll exists and does NOT include school_udise as first column, recreate it
    if (cols.length > 0 && !(cols.length >= 3 && cols[0] === 'school_udise' && cols.includes('eyatta') && cols.includes('exam_no'))) {
      console.log(`➖ Dropping old uniq_roll (${cols.join(',')}) and creating new uniq_roll (school_udise, eyatta, exam_no)`);
      try {
        await db.query("ALTER TABLE `students` DROP INDEX uniq_roll");
      } catch (dropErr) {
        console.warn('Could not drop uniq_roll (may not exist exactly):', dropErr.message);
      }

      // Create new unique index including school_udise
      try {
        await db.query("ALTER TABLE `students` ADD UNIQUE KEY uniq_roll (school_udise, eyatta, exam_no)");
        console.log('✅ Recreated uniq_roll including school_udise');
      } catch (createErr) {
        console.error('❌ Failed to create new uniq_roll:', createErr.message);
      }
    } else {
      console.log('✅ students.uniq_roll already includes school_udise or does not exist');
    }
  } catch (err) {
    console.error('⚠️ adjustStudentsUniqueIndex warning:', err.message);
  }
}
