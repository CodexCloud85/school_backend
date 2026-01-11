const express = require('express');
const router = express.Router();
const { getCurrentYear, listPools } = require('../db');

// No auth; this is a dev helper. Be careful in production.
router.get('/', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const year = req.app.locals.academicYear || null;
    const dbName = req.app.locals.currentDatabase || null;

    if (!db) {
      return res.json({ success: false, message: 'No DB connection', year, dbName });
    }

    // Gather simple counts
    const counts = {};
    const tables = ['students', 'users', 'shala_mahiti', 'cce_marks'];

    for (const t of tables) {
      try {
        const [rows] = await db.query(`SELECT COUNT(*) as cnt FROM \`${t}\``);
        counts[t] = rows[0].cnt;
      } catch (err) {
        counts[t] = `error: ${err.message}`;
      }
    }

    res.json({ success: true, year, dbName, counts, debugPools: { currentYear: getCurrentYear(), pools: listPools() } });
  } catch (err) {
    console.error('Debug route error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
