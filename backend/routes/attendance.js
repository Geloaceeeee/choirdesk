const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms, requireRole("admin", "secretary"));

const STATUSES = ["Present", "Absent", "Late", "Excused"];

const REHEARSAL_FIELDS = `
  id, title,
  TO_CHAR(rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
  LEFT(start_time::text, 5) AS start_time,
  LEFT(end_time::text, 5) AS end_time,
  venue`;

function cleanRecords(input) {
  if (!Array.isArray(input) || !input.length) return { error: "No attendance records provided" };
  const seen = new Set();
  const records = [];
  for (const r of input) {
    const user_id = Number(r.user_id);
    const actual_status = r.actual_status || null;
    const remarks = String(r.remarks ?? "").trim() || null;
    if (!Number.isInteger(user_id) || seen.has(user_id)) return { error: "Invalid member in the list" };
    if (actual_status && !STATUSES.includes(actual_status)) return { error: "Invalid attendance status" };
    if (remarks && remarks.length > 255) return { error: "Remarks are too long (255 characters max)" };
    seen.add(user_id);
    records.push({ user_id, actual_status, remarks });
  }
  return { records };
}

// Locks the rehearsal row so two people cannot save or finalize at once
async function lockRehearsal(conn, id) {
  const [rows] = await conn.execute(
    `SELECT id, (rehearsal_date + start_time) <= LOCALTIMESTAMP AS started
     FROM rehearsals WHERE id = ? FOR UPDATE`,
    [id]
  );
  return rows[0];
}

async function isFinalized(conn, id) {
  const [[row]] = await conn.execute(
    "SELECT COUNT(*) AS n FROM attendance WHERE rehearsal_id = ? AND finalized_at IS NOT NULL",
    [id]
  );
  return row.n > 0;
}

// Returns false if any listed member is not an active user
async function upsertRecords(conn, rehearsalId, records) {
  const ids = records.map((r) => r.user_id);
  const [users] = await conn.execute(
    `SELECT id FROM users WHERE status = 'active' AND id IN (${ids.map(() => "?").join(",")})`,
    ids
  );
  if (users.length !== ids.length) return false;

  for (const r of records) {
    await conn.execute(
      `INSERT INTO attendance (rehearsal_id, user_id, actual_status, remarks)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (rehearsal_id, user_id)
       DO UPDATE SET actual_status = EXCLUDED.actual_status, remarks = EXCLUDED.remarks`,
      [rehearsalId, r.user_id, r.actual_status, r.remarks]
    );
  }
  return true;
}

// GET /api/attendance/rehearsals  (rehearsals that have started)
router.get("/rehearsals", async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT r.id, r.title,
              TO_CHAR(r.rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
              LEFT(r.start_time::text, 5) AS start_time,
              r.venue,
              (SELECT COUNT(*) FROM attendance a
               WHERE a.rehearsal_id = r.id AND a.finalized_at IS NOT NULL) AS finalized_count
       FROM rehearsals r
       WHERE (r.rehearsal_date + r.start_time) <= LOCALTIMESTAMP
       ORDER BY r.rehearsal_date DESC, r.start_time DESC
       LIMIT 60`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve rehearsals" });
  }
});

// GET /api/attendance/rehearsal/:id  (roster)
router.get("/rehearsal/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ message: "Invalid rehearsal" });

    const [rehearsals] = await db.execute(
      `SELECT ${REHEARSAL_FIELDS}, (rehearsal_date + start_time) <= LOCALTIMESTAMP AS started
       FROM rehearsals WHERE id = ?`,
      [id]
    );
    if (!rehearsals.length) return res.status(404).json({ message: "Rehearsal not found" });

    const finalized = await isFinalized(db, id);
    let finalized_by = null;
    let finalized_at = null;

    let roster;
    if (finalized) {
      // A finalized roster shows exactly who was recorded
      [roster] = await db.execute(
        `SELECT u.id AS user_id, u.full_name, u.voice_section,
                a.rsvp_status, a.rsvp_reason, a.actual_status, a.remarks
         FROM attendance a JOIN users u ON u.id = a.user_id
         WHERE a.rehearsal_id = ? AND a.finalized_at IS NOT NULL
         ORDER BY u.full_name`,
        [id]
      );
      const [info] = await db.execute(
        `SELECT f.full_name AS finalized_by_name,
                TO_CHAR(a.finalized_at, 'YYYY-MM-DD HH24:MI') AS finalized_at_text
         FROM attendance a LEFT JOIN users f ON f.id = a.finalized_by
         WHERE a.rehearsal_id = ? AND a.finalized_at IS NOT NULL LIMIT 1`,
        [id]
      );
      finalized_by = info[0]?.finalized_by_name ?? null;
      finalized_at = info[0]?.finalized_at_text ?? null;
    } else {
      [roster] = await db.execute(
        `SELECT u.id AS user_id, u.full_name, u.voice_section,
                a.rsvp_status, a.rsvp_reason, a.actual_status, a.remarks
         FROM users u
         LEFT JOIN attendance a ON a.user_id = u.id AND a.rehearsal_id = ?
         WHERE u.status = 'active'
         ORDER BY u.full_name`,
        [id]
      );
    }

    res.json({ rehearsal: rehearsals[0], finalized, finalized_by, finalized_at, roster });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load attendance" });
  }
});

// PUT /api/attendance/rehearsal/:id  (save draft)
router.put("/rehearsal/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: "Invalid rehearsal" });
  const { records, error } = cleanRecords(req.body.records);
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const rehearsal = await lockRehearsal(conn, id);
    if (!rehearsal) { await conn.rollback(); return res.status(404).json({ message: "Rehearsal not found" }); }
    if (!rehearsal.started) {
      await conn.rollback();
      return res.status(400).json({ message: "Attendance can only be recorded once the rehearsal has started" });
    }
    if (await isFinalized(conn, id)) {
      await conn.rollback();
      return res.status(409).json({ message: "Attendance is finalized and locked" });
    }
    if (!(await upsertRecords(conn, id, records))) {
      await conn.rollback();
      return res.status(400).json({ message: "The list contains an unknown or inactive member" });
    }
    await conn.commit();

    await logActivity(req, "SAVE_ATTENDANCE", "rehearsal", id, `Draft saved (${records.length} members)`);
    res.json({ message: "Draft saved" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to save attendance" });
  } finally {
    conn.release();
  }
});

// POST /api/attendance/rehearsal/:id/finalize
router.post("/rehearsal/:id/finalize", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: "Invalid rehearsal" });
  const { records, error } = cleanRecords(req.body.records);
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const rehearsal = await lockRehearsal(conn, id);
    if (!rehearsal) { await conn.rollback(); return res.status(404).json({ message: "Rehearsal not found" }); }
    if (!rehearsal.started) {
      await conn.rollback();
      return res.status(400).json({ message: "Attendance can only be finalized once the rehearsal has started" });
    }
    if (await isFinalized(conn, id)) {
      await conn.rollback();
      return res.status(409).json({ message: "Attendance is already finalized" });
    }
    if (!(await upsertRecords(conn, id, records))) {
      await conn.rollback();
      return res.status(400).json({ message: "The list contains an unknown or inactive member" });
    }

    const [[missing]] = await conn.execute(
      `SELECT COUNT(*) AS n FROM users u
       LEFT JOIN attendance a ON a.user_id = u.id AND a.rehearsal_id = ?
       WHERE u.status = 'active' AND a.actual_status IS NULL`,
      [id]
    );
    if (missing.n > 0) {
      await conn.rollback();
      return res.status(400).json({ message: `${missing.n} member(s) still have no status. Mark everyone before finalizing.` });
    }

    await conn.execute(
      `UPDATE attendance SET finalized_by = ?, finalized_at = LOCALTIMESTAMP
       WHERE rehearsal_id = ? AND actual_status IS NOT NULL`,
      [req.user.id, id]
    );
    await conn.commit();

    await logActivity(req, "FINALIZE_ATTENDANCE", "rehearsal", id, `${records.length} members recorded`);
    res.json({ message: "Attendance finalized" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to finalize attendance" });
  } finally {
    conn.release();
  }
});

// POST /api/attendance/rehearsal/:id/reopen  (admin only, reason required)
router.post("/rehearsal/:id/reopen", requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body.reason || "").trim();
    if (!Number.isInteger(id)) return res.status(400).json({ message: "Invalid rehearsal" });
    if (reason.length < 3) return res.status(400).json({ message: "A reason is required to reopen attendance" });
    if (reason.length > 255) return res.status(400).json({ message: "Reason is too long (255 characters max)" });

    if (!(await isFinalized(db, id))) return res.status(400).json({ message: "This attendance is not finalized" });

    await db.execute(
      "UPDATE attendance SET finalized_by = NULL, finalized_at = NULL WHERE rehearsal_id = ?",
      [id]
    );
    await logActivity(req, "REOPEN_ATTENDANCE", "rehearsal", id, reason);
    res.json({ message: "Attendance reopened" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to reopen attendance" });
  }
});

module.exports = router;