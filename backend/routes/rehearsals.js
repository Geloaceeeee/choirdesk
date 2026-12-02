const crypto = require("crypto");
const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms);

const canView = requireRole("admin", "officer", "secretary");
const canEdit = requireRole("admin", "officer");

const MAX_OCCURRENCES = 100;
const emptyToNull = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());
const isDateString = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !isNaN(new Date(`${v}T00:00:00Z`));
const idOf = (req) => {
  const n = Number(req.params.id);
  return Number.isInteger(n) ? n : null;
};

const SELECT_FIELDS = `
  r.id, r.title, r.series_id,
  TO_CHAR(r.rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
  LEFT(r.start_time::text, 5) AS start_time,
  LEFT(r.end_time::text, 5) AS end_time,
  r.venue, r.notes`;

// Plain date math in UTC so time zones can never shift a day
function expandDates(start, until, days) {
  const out = [];
  const d = new Date(`${start}T00:00:00Z`);
  const end = new Date(`${until}T00:00:00Z`);
  while (d <= end) {
    if (days.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function validate(body, { allowRepeat = false } = {}) {
  const title = emptyToNull(body.title);
  const rehearsal_date = emptyToNull(body.rehearsal_date);
  const start_time = emptyToNull(body.start_time);
  const end_time = emptyToNull(body.end_time);

  if (!title) return { error: "Title is required" };
  if (!rehearsal_date || !isDateString(rehearsal_date)) return { error: "A valid date is required" };
  if (!start_time || !/^\d{2}:\d{2}(:\d{2})?$/.test(start_time)) return { error: "A valid start time is required" };
  if (end_time && !/^\d{2}:\d{2}(:\d{2})?$/.test(end_time)) return { error: "Invalid end time" };
  if (end_time && end_time <= start_time) return { error: "End time must be after the start time" };

  const piece_ids = Array.isArray(body.piece_ids)
    ? [...new Set(body.piece_ids.map(Number).filter(Number.isInteger))]
    : [];

  let dates = [rehearsal_date];
  let repeating = false;

  if (allowRepeat && body.repeat) {
    const days = Array.isArray(body.repeat.days)
      ? [...new Set(body.repeat.days.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))]
      : [];
    const until = emptyToNull(body.repeat.until);

    if (!days.length) return { error: "Choose at least one day of the week to repeat on" };
    if (!until || !isDateString(until)) return { error: "Choose the date the repeating schedule ends" };
    if (until < rehearsal_date) return { error: "The end date must be on or after the first date" };

    dates = expandDates(rehearsal_date, until, days);
    if (!dates.length) return { error: "No dates match the days you chose in that range" };
    if (dates.length > MAX_OCCURRENCES) {
      return { error: `That would create ${dates.length} rehearsals. The limit is ${MAX_OCCURRENCES}, so choose an earlier end date.` };
    }
    repeating = true;
  }

  return {
    data: {
      title, rehearsal_date, start_time, end_time,
      venue: emptyToNull(body.venue), notes: emptyToNull(body.notes),
      piece_ids, dates, repeating,
    },
  };
}

async function piecesExist(conn, ids) {
  if (!ids.length) return true;
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS n FROM music_pieces WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids
  );
  return rows[0].n === ids.length;
}

async function savePieces(conn, rehearsalId, ids) {
  await conn.execute("DELETE FROM rehearsal_pieces WHERE rehearsal_id = ?", [rehearsalId]);
  for (const pieceId of ids) {
    await conn.execute("INSERT INTO rehearsal_pieces (rehearsal_id, piece_id) VALUES (?, ?)", [rehearsalId, pieceId]);
  }
}

// GET /api/rehearsals?when=upcoming|past|all&search=
router.get("/", canView, async (req, res) => {
  try {
    const { when = "upcoming", search } = req.query;
    let sql = `
      SELECT ${SELECT_FIELDS},
        (SELECT COUNT(*) FROM rehearsal_pieces rp WHERE rp.rehearsal_id = r.id) AS piece_count,
        (SELECT COUNT(*) FROM attendance a WHERE a.rehearsal_id = r.id AND a.rsvp_status IN ('Attending','Late')) AS attending,
        (SELECT COUNT(*) FROM attendance a WHERE a.rehearsal_id = r.id AND a.finalized_at IS NOT NULL) AS finalized_count
      FROM rehearsals r WHERE 1 = 1`;
    const params = [];

    if (when === "upcoming") sql += " AND (r.rehearsal_date + r.start_time) >= LOCALTIMESTAMP";
    if (when === "past") sql += " AND (r.rehearsal_date + r.start_time) < LOCALTIMESTAMP";
    if (search) {
      sql += " AND (r.title ILIKE ? OR r.venue ILIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    sql += when === "past"
      ? " ORDER BY r.rehearsal_date DESC, r.start_time DESC"
      : " ORDER BY r.rehearsal_date ASC, r.start_time ASC";

    const [rows] = await db.execute(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve rehearsals" });
  }
});

// DELETE /api/rehearsals/series/:seriesId  (upcoming ones only, never finalized ones)
router.delete("/series/:seriesId", canEdit, async (req, res) => {
  try {
    const [result] = await db.execute(
      `DELETE FROM rehearsals r
       WHERE r.series_id = ?
         AND (r.rehearsal_date + r.start_time) >= LOCALTIMESTAMP
         AND NOT EXISTS (
           SELECT 1 FROM attendance a
           WHERE a.rehearsal_id = r.id AND a.finalized_at IS NOT NULL
         )`,
      [req.params.seriesId]
    );
    await logActivity(req, "DELETE_SERIES", "rehearsal", null, `${result.affectedRows} upcoming rehearsals removed`);
    res.json({ message: `${result.affectedRows} upcoming rehearsal(s) deleted`, deleted: result.affectedRows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to delete the series" });
  }
});

// GET /api/rehearsals/:id
router.get("/:id", canView, async (req, res) => {
  try {
    const id = idOf(req);
    if (id === null) return res.status(404).json({ message: "Rehearsal not found" });

    const [rows] = await db.execute(`SELECT ${SELECT_FIELDS} FROM rehearsals r WHERE r.id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ message: "Rehearsal not found" });

    const [pieces] = await db.execute(
      `SELECT p.id, p.title, p.composer, p.voicing
       FROM rehearsal_pieces rp JOIN music_pieces p ON p.id = rp.piece_id
       WHERE rp.rehearsal_id = ? ORDER BY p.title`,
      [id]
    );
    res.json({ ...rows[0], pieces, piece_ids: pieces.map((p) => p.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve rehearsal" });
  }
});

// POST /api/rehearsals  (one rehearsal, or a weekly series when body.repeat is set)
router.post("/", canEdit, async (req, res) => {
  const { data, error } = validate(req.body, { allowRepeat: true });
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    const [[chk]] = await conn.execute("SELECT ?::date >= CURRENT_DATE AS ok", [data.rehearsal_date]);
    if (!chk.ok) return res.status(400).json({ message: "New rehearsals cannot be scheduled in the past" });
    if (!(await piecesExist(conn, data.piece_ids))) return res.status(400).json({ message: "One or more pieces do not exist" });

    const seriesId = data.repeating ? crypto.randomUUID() : null;

    await conn.beginTransaction();
    let firstId = null;
    for (const date of data.dates) {
      const [result] = await conn.execute(
        `INSERT INTO rehearsals (title, rehearsal_date, start_time, end_time, venue, notes, created_by, series_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [data.title, date, data.start_time, data.end_time, data.venue, data.notes, req.user.id, seriesId]
      );
      await savePieces(conn, result.insertId, data.piece_ids);
      if (firstId === null) firstId = result.insertId;
    }
    await conn.commit();

    await logActivity(
      req, "CREATE", "rehearsal", firstId,
      data.repeating
        ? `${data.title}: weekly series of ${data.dates.length} (${data.dates[0]} to ${data.dates[data.dates.length - 1]})`
        : `${data.title} on ${data.rehearsal_date}`
    );
    res.status(201).json({
      id: firstId,
      created: data.dates.length,
      message: data.repeating ? `${data.dates.length} rehearsals created` : "Rehearsal created",
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to create rehearsal" });
  } finally {
    conn.release();
  }
});

// PUT /api/rehearsals/:id  (edits this one rehearsal only)
router.put("/:id", canEdit, async (req, res) => {
  const id = idOf(req);
  if (id === null) return res.status(404).json({ message: "Rehearsal not found" });
  const { data, error } = validate(req.body);
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    const [exists] = await conn.execute("SELECT id FROM rehearsals WHERE id = ?", [id]);
    if (!exists.length) return res.status(404).json({ message: "Rehearsal not found" });
    if (!(await piecesExist(conn, data.piece_ids))) return res.status(400).json({ message: "One or more pieces do not exist" });

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE rehearsals SET title = ?, rehearsal_date = ?, start_time = ?, end_time = ?, venue = ?, notes = ?
       WHERE id = ?`,
      [data.title, data.rehearsal_date, data.start_time, data.end_time, data.venue, data.notes, id]
    );
    await savePieces(conn, id, data.piece_ids);
    await conn.commit();

    await logActivity(req, "UPDATE", "rehearsal", id, `${data.title} on ${data.rehearsal_date}`);
    res.json({ message: "Rehearsal updated" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to update rehearsal" });
  } finally {
    conn.release();
  }
});

// DELETE /api/rehearsals/:id
router.delete("/:id", canEdit, async (req, res) => {
  try {
    const id = idOf(req);
    if (id === null) return res.status(404).json({ message: "Rehearsal not found" });

    const [rows] = await db.execute("SELECT title FROM rehearsals WHERE id = ?", [id]);
    if (!rows.length) return res.status(404).json({ message: "Rehearsal not found" });

    const [[fin]] = await db.execute(
      "SELECT COUNT(*) AS n FROM attendance WHERE rehearsal_id = ? AND finalized_at IS NOT NULL",
      [id]
    );
    if (fin.n > 0) {
      return res.status(409).json({ message: "This rehearsal has finalized attendance and cannot be deleted" });
    }

    await db.execute("DELETE FROM rehearsals WHERE id = ?", [id]);
    await logActivity(req, "DELETE", "rehearsal", id, rows[0].title);
    res.json({ message: "Rehearsal deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to delete rehearsal" });
  }
});

module.exports = router;