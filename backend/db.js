const mysql = require("mysql2/promise");
const { initializeSchema: initializeExternalSchema } = require("./schema");

// ================= BASE CONFIG =================
const baseConfig = {
  host: "localhost",
  user: "root",
  password: "Tamanke8381",
  timezone: 'Z',
  dateStrings: true,
  charset: "utf8mb4"  // ✅ Add this
};

// ================= CONNECTION POOL CACHE =================
const connectionPools = {};
// Keep currentYear in the same format as the UI (e.g. "2025-26")
let currentYear = "2025-26";

// ================= GET DB CONNECTION POOL =================
async function getDbConnection(year = "2025-2026") {
  const dbName = `school_cce_${year.replace(/-/g, "_")}`;

  // Return existing pool if available and set it as the current year
  if (connectionPools[year]) {
    console.log(`♻️ Reusing existing pool for: ${dbName}`);
    // Ensure getCurrentConnection() returns this pool
    currentYear = year;
    return connectionPools[year];
  }

  try {
    // 1️⃣ Connect WITHOUT database to create it
    const rootConn = await mysql.createConnection(baseConfig);

    // 2️⃣ Create DB if not exists
    await rootConn.query(`CREATE DATABASE IF NOT EXISTS ${dbName} 
                          CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await rootConn.end();

    // 3️⃣ Create CONNECTION POOL (not single connection)
    const pool = mysql.createPool({
      ...baseConfig,
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      charset: "utf8mb4",  // ✅ Add this
      collation: "utf8mb4_unicode_ci"  // ✅ Add this
    });

    // 4️⃣ Test connection
    const testConn = await pool.getConnection();
    await testConn.ping();
    testConn.release();

    // 5️⃣ Initialize schema (use external comprehensive schema)
    await initializeExternalSchema(pool);

    // 6️⃣ Run migration for shala_mahiti
    await migrateShalaMAhitiTable(pool);  // ✅ Add this

    // 7️⃣ Cache the pool
    connectionPools[year] = pool;
    currentYear = year;

    console.log(`✅ Connected to DB: ${dbName}`);
    return pool;

  } catch (err) {
    console.error("❌ DB Connection Error:", err);
    throw err;
  }
}

// ================= GET CURRENT CONNECTION =================
function getCurrentConnection() {
  return connectionPools[currentYear];
}

// ================= CLOSE OLD CONNECTIONS =================
async function closeConnection(year) {
  if (connectionPools[year]) {
    await connectionPools[year].end();
    delete connectionPools[year];
    console.log(`🔒 Closed connection pool for: ${year}`);
  }
}

// ================= SCHEMA INITIALIZER =================
async function initializeSchema(db) {
  console.log("📦 Ensuring all tables exist...");

  const tables = [
    // ===== STUDENTS =====
    `CREATE TABLE IF NOT EXISTS students (
      id INT AUTO_INCREMENT PRIMARY KEY,
      exam_no INT,
      register_no INT,
      student_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      gender VARCHAR(20),
      eyatta INT,
      division VARCHAR(10),
      student_uid VARCHAR(50),
      aadhar VARCHAR(20),
      father_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      mother_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      father_occupation VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      mother_occupation VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      mother_tongue VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      religion VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      caste VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      caste_category VARCHAR(50),
      address TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      dob DATE,
      age INT,
      admission_date DATE,
      weight_term1 INT,
      height_term1 INT,
      weight_term2 INT,
      height_term2 INT,
      photo VARCHAR(255),
      UNIQUE KEY uniq_roll (eyatta, exam_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== ATTENDANCE (DAILY – OPTIONAL) =====
    `CREATE TABLE IF NOT EXISTS attendance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT,
      date DATE,
      status ENUM('Present','Absent'),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_student_date (student_id, date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== ATTENDANCE STUDENTS (MONTHLY) =====
    `CREATE TABLE IF NOT EXISTS attendance_students (
      exam_no INT,
      std INT,
      year VARCHAR(20),
      jun INT DEFAULT 0, jul INT DEFAULT 0, aug INT DEFAULT 0,
      sep INT DEFAULT 0, oct INT DEFAULT 0, nov INT DEFAULT 0,
      decm INT DEFAULT 0, jan INT DEFAULT 0, feb INT DEFAULT 0,
      mar INT DEFAULT 0, apr INT DEFAULT 0, may INT DEFAULT 0,
      total INT DEFAULT 0,
      PRIMARY KEY (exam_no, std, year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== ATTENDANCE YEAR DAYS =====
    `CREATE TABLE IF NOT EXISTS attendance_year_days (
      academic_year VARCHAR(20),
      std INT,
      jun INT DEFAULT 0, jul INT DEFAULT 0, aug INT DEFAULT 0,
      sep INT DEFAULT 0, oct INT DEFAULT 0, nov INT DEFAULT 0,
      decm INT DEFAULT 0, jan INT DEFAULT 0, feb INT DEFAULT 0,
      mar INT DEFAULT 0, apr INT DEFAULT 0, may INT DEFAULT 0,
      PRIMARY KEY (academic_year, std)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== CCE MARKS =====
    `CREATE TABLE IF NOT EXISTS cce_marks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      exam_no INT,
      std INT,
      subject VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      term ENUM('first','second'),
      a1 INT DEFAULT 0, a2 INT DEFAULT 0, a3 INT DEFAULT 0, a4 INT DEFAULT 0,
      a5 INT DEFAULT 0, a6 INT DEFAULT 0, a7 INT DEFAULT 0, a8 INT DEFAULT 0,
      formative_total INT DEFAULT 0,
      written INT DEFAULT 0,
      practical INT DEFAULT 0,
      oral INT DEFAULT 0,
      summative_total INT DEFAULT 0,
      grand_total INT DEFAULT 0,
      UNIQUE KEY uniq_cce (exam_no, std, subject, term)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== VARNANATMAK NONDI =====
    `CREATE TABLE IF NOT EXISTS varnanatmak_nondi (
      roll_no INT,
      std INT,
      term ENUM('first','second'),
      marathi TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      english TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      maths TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      evs TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      art TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      work_exp TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      phy_health TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      vishesh_pragati TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      avad_chhand TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      avashyak_sudharana TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      PRIMARY KEY (roll_no, std, term)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    // ===== SHALA MAHITI =====
    `CREATE TABLE IF NOT EXISTS shala_mahiti (
      id INT AUTO_INCREMENT PRIMARY KEY,
      management_name VARCHAR(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      school_name VARCHAR(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      udise VARCHAR(50),
      address TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      teacher_1 VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      teacher_2 VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      teacher_3 VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      teacher_4 VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      teacher_5 VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      school_logo VARCHAR(255),
      saraswati_logo VARCHAR(255)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  ];

  for (const sql of tables) {
    await db.query(sql);
  }

  console.log("✅ All tables ensured");
}

// ================= MIGRATION FUNCTION =================
async function migrateShalaMAhitiTable(db) {
  try {
    console.log("🔧 Checking shala_mahiti table structure...");

    const [columns] = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'shala_mahiti'
    `);

    const existingColumns = columns.map(col => col.COLUMN_NAME);

    const requiredColumns = {
      'kendra': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'taluka': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'district': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'medium': 'VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'classes': 'VARCHAR(20) DEFAULT NULL',
      'division': 'VARCHAR(50) DEFAULT NULL',
      'headmaster': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'mobile': 'VARCHAR(15) DEFAULT NULL',
      'email': 'VARCHAR(100) DEFAULT NULL',
      'result_date': 'DATE DEFAULT NULL',
      'previous_year_start': 'DATE DEFAULT NULL',
      'cluster_head': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'education_officer': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL',
      'block_officer': 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL'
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
    console.error("⚠️ Migration warning:", err.message);
  }
}

// ================= EXPORT =================
module.exports = { 
  getDbConnection, 
  getCurrentConnection,
  closeConnection 
  ,
  // Debug helpers
  getCurrentYear: () => currentYear,
  listPools: () => Object.keys(connectionPools)
};
