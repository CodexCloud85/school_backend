const express = require("express");
const router = express.Router();

// GET /api/get-report-card-data?std=1&roll=5
router.get('/get-report-card-data', async (req, res) => {
  try {
    const db = req.app.locals.db;
    if (!db) return res.status(500).json({ error: 'Database not initialized' });

    const { std, roll } = req.query;
    if (!std || !roll) return res.status(400).json({ error: 'std and roll are required' });

    const eyatta = parseInt(std, 10);
    const examNo = parseInt(roll, 10);
    if (isNaN(eyatta) || isNaN(examNo)) return res.status(400).json({ error: 'std and roll must be numbers' });

    // 1) Student (tenant-scoped)
    const [students] = await db.query(
      `SELECT * FROM students WHERE eyatta = ? AND exam_no = ? AND school_udise = ? LIMIT 1`,
      [eyatta, examNo, req.school_udise]
    );

    if (students.length === 0) return res.json({ found: false });

    const student = students[0];
    student.photo_url = student.photo ? `/uploads/students/${student.photo}` : null;

    // 2) School info
    const [shRows] = await db.query(`SELECT * FROM shala_mahiti WHERE school_udise = ? LIMIT 1`, [req.school_udise]);
    const sh = shRows.length > 0 ? shRows[0] : {};
    // keep original filename and also provide a full uploads URL
    sh.school_logo_filename = sh.school_logo || null;
    sh.saraswati_logo_filename = sh.saraswati_logo || null;
    sh.school_logo = sh.school_logo_filename;
    sh.saraswati_logo = sh.saraswati_logo_filename;
    // logos are stored under uploads/logos
    sh.school_logo_url = sh.school_logo_filename ? `/uploads/logos/${sh.school_logo_filename}` : null;
    sh.saraswati_logo_url = sh.saraswati_logo_filename ? `/uploads/logos/${sh.saraswati_logo_filename}` : null;

    // Academic year to use for attendance lookups
    const academicYear = req.app.locals.academicYear || '2025-26';

    // 3) Attendance: work days (attendance_year_days) and present (attendance_students)
    const [yearDaysRows] = await db.query(
      `SELECT * FROM attendance_year_days WHERE academic_year = ? AND std = ? AND school_udise = ? LIMIT 1`,
      [academicYear, eyatta, req.school_udise]
    );

    const work = (yearDaysRows[0]) || { jun:0, jul:0, aug:0, sep:0, oct:0, nov:0, decm:0, jan:0, feb:0, mar:0, apr:0, may:0 };

    const [attRows] = await db.query(
      `SELECT * FROM attendance_students WHERE exam_no = ? AND std = ? AND year = ? AND school_udise = ? LIMIT 1`,
      [examNo, eyatta, academicYear, req.school_udise]
    );

    const present = (attRows[0]) || { jun:0, jul:0, aug:0, sep:0, oct:0, nov:0, decm:0, jan:0, feb:0, mar:0, apr:0, may:0 };

    // 4) Marks - cce_marks table for both terms
    const normalizeSubject = (raw) => {
      if (!raw) return null;
      const s = String(raw).toLowerCase();
      if (s.includes('marathi') || s.includes('मराठी')) return 'marathi';
      if (s.includes('hindi') || s.includes('हिंदी')) return 'hindi';
      if (s.includes('english') || s.includes('इंग्रजी')) return 'english';
      if (s.includes('math') || s.includes('गणित')) return 'maths';
      if (s.includes('evs') || s.includes('परिसर') || s.includes('environment')) return 'evs';
      if (s.includes('social') || s.includes('सामाजिक') || s.includes('सा.')) return 'social';
      if (s.includes('art') || s.includes('कला')) return 'art';
      if (s.includes('work') || s.includes('कार्य') || s.includes('कार्यानुभव')) return 'work';
      if (s.includes('sport') || s.includes('physical') || s.includes('आरोग्य') || s.includes('खेल')) return 'sports';
      return s.replace(/[^a-z0-9_]/g, '_');
    };

    const subjects = ['marathi','hindi','english','maths','evs','social','art','work','sports'];

    const fetchTermMarks = async (term) => {
      const [rows] = await db.query(`SELECT * FROM cce_marks WHERE std = ? AND exam_no = ? AND term = ? AND school_udise = ?`, [eyatta, examNo, term, req.school_udise]);
      const map = {};
      for (const r of rows) {
        const key = normalizeSubject(r.subject) || r.subject;
        const value = r.grand_total != null ? r.grand_total : (r.formative_total != null ? r.formative_total : r.summative_total);
        map[key] = value;
      }
      const out = {};
      for (const s of subjects) out[s] = map[s] != null ? map[s] : '';
      return out;
    };

    const firstMarks = await fetchTermMarks('first');
    const secondMarks = await fetchTermMarks('second');

    // 5) Remarks - varnanatmak_nondi table
    const [r1] = await db.query(`SELECT * FROM varnanatmak_nondi WHERE std = ? AND roll_no = ? AND term = 'first' AND school_udise = ? LIMIT 1`, [eyatta, examNo, req.school_udise]);
    const [r2] = await db.query(`SELECT * FROM varnanatmak_nondi WHERE std = ? AND roll_no = ? AND term = 'second' AND school_udise = ? LIMIT 1`, [eyatta, examNo, req.school_udise]);

    const mapRemarks = (r) => {
      if (!r) return {
        marathi:'', english:'', maths:'', evs:'', art:'', work:'', sports:'',
        vishesh_pragati:'', vishesh_pragati_1:'', vishesh_pragati_2:'', vishesh_pragati_3:'',
        avad_chhand:'', avad_chhand_1:'', avad_chhand_2:'', avad_chhand_3:'',
        avashyak_sudharana:'', avashyak_sudharana_1:'', avashyak_sudharana_2:'', avashyak_sudharana_3:''
      };

      return {
        marathi: r.marathi || '',
        english: r.english || '',
        maths: r.maths || '',
        evs: r.evs || '',
        art: r.art || '',
        work: r.work_exp || r.work || '',
        sports: r.phy_health || r.phy || '',
        // Observational (vishesh_pragati, avad_chhand, avashyak_sudharana)
        vishesh_pragati: r.vishesh_pragati || '',
        vishesh_pragati_1: r.vishesh_pragati_1 || '',
        vishesh_pragati_2: r.vishesh_pragati_2 || '',
        vishesh_pragati_3: r.vishesh_pragati_3 || '',
        avad_chhand: r.avad_chhand || '',
        avad_chhand_1: r.avad_chhand_1 || '',
        avad_chhand_2: r.avad_chhand_2 || '',
        avad_chhand_3: r.avad_chhand_3 || '',
        avashyak_sudharana: r.avashyak_sudharana || '',
        avashyak_sudharana_1: r.avashyak_sudharana_1 || '',
        avashyak_sudharana_2: r.avashyak_sudharana_2 || '',
        avashyak_sudharana_3: r.avashyak_sudharana_3 || ''
      };
    };

    const remarks = { first: mapRemarks(r1[0]), second: mapRemarks(r2[0]) };

    res.json({
      found: true,
      student,
      shala: sh,
      attendance: { work, present },
      grades: { first: firstMarks, second: secondMarks },
      remarks
    });
  } catch (err) {
    console.error('Error in report card route:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
