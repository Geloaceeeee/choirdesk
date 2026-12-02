const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms);

// GET /api/dashboard/next-rehearsal
router.get("/next-rehearsal", async (req, res) => {
  try {
    const [[total]] = await db.execute("SELECT COUNT(*) AS n FROM users WHERE status = 'active'");

    const [rows] = await db.execute(
      `SELECT id, title,
              TO_CHAR(rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
              LEFT(start_time::text, 5) AS start_time,
              LEFT(end_time::text, 5) AS end_time,
              venue, notes
       FROM rehearsals
       WHERE (rehearsal_date + start_time) >= LOCALTIMESTAMP
       ORDER BY rehearsals.rehearsal_date ASC, rehearsals.start_time ASC
       LIMIT 1`
    );
    if (!rows.length) return res.json({ rehearsal: null, total_members: Number(total.n) });
    const rehearsal = rows[0];

    const [pieces] = await db.execute(
      `SELECT p.id, p.title, p.composer, p.voicing
       FROM rehearsal_pieces rp
       JOIN music_pieces p ON p.id = rp.piece_id
       WHERE rp.rehearsal_id = ?
       ORDER BY p.title`,
      [rehearsal.id]
    );

    const [[counts]] = await db.execute(
      `SELECT COUNT(*) FILTER (WHERE a.rsvp_status IN ('Attending','Late')) AS attending,
              COUNT(*) FILTER (WHERE a.rsvp_status = 'Late') AS late,
              COUNT(*) FILTER (WHERE a.rsvp_status = 'Not Attending') AS not_attending,
              COUNT(*) FILTER (WHERE a.rsvp_status IS NULL) AS pending
       FROM users u
       LEFT JOIN attendance a ON a.user_id = u.id AND a.rehearsal_id = ?
       WHERE u.status = 'active'`,
      [rehearsal.id]
    );

    const [mine] = await db.execute(
      "SELECT rsvp_status, rsvp_reason FROM attendance WHERE rehearsal_id = ? AND user_id = ?",
      [rehearsal.id, req.user.id]
    );

    res.json({
      rehearsal,
      pieces,
      attending: Number(counts.attending),
      late: Number(counts.late),
      not_attending: Number(counts.not_attending),
      pending: Number(counts.pending),
      total_members: Number(total.n),
      my_rsvp: mine[0] || null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load the next rehearsal" });
  }
});

// POST /api/dashboard/rsvp
router.post("/rsvp", async (req, res) => {
  try {
    const rehearsalId = Number(req.body.rehearsal_id);
    const { rsvp_status } = req.body;
    const reason = (req.body.reason || "").trim();

    if (!Number.isInteger(rehearsalId)) return res.status(400).json({ message: "Invalid rehearsal" });
    if (!["Attending", "Late", "Not Attending"].includes(rsvp_status)) {
      return res.status(400).json({ message: "Invalid response" });
    }
    if (rsvp_status === "Not Attending" && !reason) {
      return res.status(400).json({ message: "Please state your reason" });
    }
    if (reason.length > 255) return res.status(400).json({ message: "Reason is too long (255 characters max)" });

    const [rows] = await db.execute(
      "SELECT id, (rehearsal_date + start_time) >= LOCALTIMESTAMP AS is_open FROM rehearsals WHERE id = ?",
      [rehearsalId]
    );
    if (!rows.length) return res.status(404).json({ message: "Rehearsal not found" });
    if (!rows[0].is_open) return res.status(400).json({ message: "Responses are closed for this rehearsal" });

    const storedReason = rsvp_status === "Not Attending" ? reason : null;
    await db.execute(
      `INSERT INTO attendance (rehearsal_id, user_id, rsvp_status, rsvp_reason)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (rehearsal_id, user_id)
       DO UPDATE SET rsvp_status = EXCLUDED.rsvp_status, rsvp_reason = EXCLUDED.rsvp_reason`,
      [rehearsalId, req.user.id, rsvp_status, storedReason]
    );

    await logActivity(req, "RSVP", "rehearsal", rehearsalId, rsvp_status + (storedReason ? `: ${storedReason}` : ""));
    res.json({ message: "Response saved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to save your response" });
  }
});

module.exports = router;