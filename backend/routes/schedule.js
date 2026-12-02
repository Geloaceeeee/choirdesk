const express = require("express");
const db = require("../config/db");
const { verifyToken, requireTerms } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms);

// GET /api/schedule  (upcoming rehearsals with pieces and the signed-in user's response)
router.get("/", async (req, res) => {
  try {
    const [rehearsals] = await db.execute(
      `SELECT id, title,
              TO_CHAR(rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
              LEFT(start_time::text, 5) AS start_time,
              LEFT(end_time::text, 5) AS end_time,
              venue, notes
       FROM rehearsals
       WHERE (rehearsal_date + start_time) >= LOCALTIMESTAMP
       ORDER BY rehearsals.rehearsal_date ASC, rehearsals.start_time ASC
       LIMIT 30`
    );
    if (!rehearsals.length) return res.json([]);

    const ids = rehearsals.map((r) => r.id);
    const marks = ids.map(() => "?").join(",");

    const [pieces] = await db.execute(
      `SELECT rp.rehearsal_id, p.id, p.title, p.composer, p.voicing, p.file_url
       FROM rehearsal_pieces rp
       JOIN music_pieces p ON p.id = rp.piece_id
       WHERE rp.rehearsal_id IN (${marks})
       ORDER BY p.title`,
      ids
    );
    const [mine] = await db.execute(
      `SELECT rehearsal_id, rsvp_status, rsvp_reason
       FROM attendance
       WHERE user_id = ? AND rehearsal_id IN (${marks})`,
      [req.user.id, ...ids]
    );

    const piecesBy = {};
    for (const p of pieces) (piecesBy[p.rehearsal_id] ||= []).push(p);
    const rsvpBy = {};
    for (const m of mine) rsvpBy[m.rehearsal_id] = m;

    res.json(
      rehearsals.map((r) => ({
        ...r,
        pieces: piecesBy[r.id] || [],
        my_rsvp: rsvpBy[r.id] || null,
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load your schedule" });
  }
});

module.exports = router;