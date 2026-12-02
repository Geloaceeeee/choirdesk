const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms, requireRole("admin", "officer", "secretary"));

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");

// Excused absences do not count against a member
const rateOf = (present, late, absent) => {
  const attended = present + late;
  const counted = attended + absent;
  return counted === 0 ? null : Math.round((attended / counted) * 100);
};

// GET /api/reports/summary
router.get("/summary", async (req, res) => {
  try {
    const [[members]] = await db.execute("SELECT COUNT(*) AS n FROM users WHERE status = 'active'");
    const [[pieces]] = await db.execute("SELECT COUNT(*) AS n FROM music_pieces");
    const [[att]] = await db.execute(
      `SELECT COUNT(*) FILTER (WHERE actual_status = 'Present') AS present,
              COUNT(*) FILTER (WHERE actual_status = 'Late') AS late,
              COUNT(*) FILTER (WHERE actual_status = 'Absent') AS absent
       FROM attendance WHERE finalized_at IS NOT NULL`
    );

    res.json({
      active_members: Number(members.n),
      pieces: Number(pieces.n),
      attendance_rate: rateOf(Number(att.present), Number(att.late), Number(att.absent)),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load the summary" });
  }
});

// GET /api/reports/attendance?from=&to=   (finalized records only)
router.get("/attendance", async (req, res) => {
  try {
    const { from, to } = req.query;
    let cond = "";
    const params = [];

    if (from) {
      if (!isDate(from)) return res.status(400).json({ message: "Invalid start date" });
      cond += " AND r.rehearsal_date >= ?::date";
      params.push(from);
    }
    if (to) {
      if (!isDate(to)) return res.status(400).json({ message: "Invalid end date" });
      cond += " AND r.rehearsal_date <= ?::date";
      params.push(to);
    }
    if (from && to && from > to) return res.status(400).json({ message: "The start date must be before the end date" });

    const [rows] = await db.execute(
      `SELECT u.id, u.full_name, u.voice_section,
              COUNT(a.id) AS recorded,
              COUNT(*) FILTER (WHERE a.actual_status = 'Present') AS present,
              COUNT(*) FILTER (WHERE a.actual_status = 'Late') AS late,
              COUNT(*) FILTER (WHERE a.actual_status = 'Absent') AS absent,
              COUNT(*) FILTER (WHERE a.actual_status = 'Excused') AS excused
       FROM users u
       LEFT JOIN (attendance a JOIN rehearsals r ON r.id = a.rehearsal_id)
         ON a.user_id = u.id AND a.finalized_at IS NOT NULL${cond}
       WHERE u.status = 'active'
       GROUP BY u.id
       ORDER BY u.full_name`,
      params
    );

    res.json(
      rows.map((r) => {
        const present = Number(r.present), late = Number(r.late), absent = Number(r.absent);
        return {
          id: r.id,
          full_name: r.full_name,
          voice_section: r.voice_section,
          recorded: Number(r.recorded),
          present, late, absent,
          excused: Number(r.excused),
          rate: rateOf(present, late, absent),
        };
      })
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to build the attendance report" });
  }
});

// GET /api/reports/repertoire
router.get("/repertoire", async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT p.id, p.title, p.composer, p.voicing, p.language, p.category,
              COUNT(r.id) AS times_rehearsed,
              TO_CHAR(MAX(r.rehearsal_date), 'YYYY-MM-DD') AS last_rehearsed
       FROM music_pieces p
       LEFT JOIN rehearsal_pieces rp ON rp.piece_id = p.id
       LEFT JOIN rehearsals r ON r.id = rp.rehearsal_id
         AND (r.rehearsal_date + r.start_time) <= LOCALTIMESTAMP
       GROUP BY p.id
       ORDER BY p.title`
    );
    res.json(rows.map((r) => ({ ...r, times_rehearsed: Number(r.times_rehearsed) })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to build the repertoire report" });
  }
});

// GET /api/reports/inventory   (one row per size; items without sizes get one row)
router.get("/inventory", requireRole("admin", "officer"), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT CONCAT(i.id, '-', COALESCE(s.id, 0)) AS id,
              i.name, i.item_type, s.size,
              COALESCE(s.quantity_total, i.quantity_total) AS quantity_total,
              COALESCE(s.quantity_available, i.quantity_available) AS quantity_available,
              i.item_condition, i.notes
       FROM inventory_items i
       LEFT JOIN inventory_sizes s ON s.item_id = i.id
       ORDER BY i.item_type, i.name, s.id`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to build the inventory report" });
  }
});

// GET /api/reports/attendance-log?from=&to=&status=attendees|all|Present|Late|Absent|Excused
router.get("/attendance-log", async (req, res) => {
  try {
    const { from, to } = req.query;
    const status = req.query.status || "attendees";

    if (!isDate(from) || !isDate(to)) return res.status(400).json({ message: "Choose a valid date range" });
    if (from > to) return res.status(400).json({ message: "The start date must be before the end date" });
    const days = (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000;
    if (days > 366) return res.status(400).json({ message: "Please choose a range of one year or less" });

    let statusSql = "";
    const params = [from, to];
    if (status === "attendees") statusSql = " AND a.actual_status IN ('Present','Late')";
    else if (["Present", "Late", "Absent", "Excused"].includes(status)) {
      statusSql = " AND a.actual_status = ?";
      params.push(status);
    } else if (status !== "all") return res.status(400).json({ message: "Invalid status filter" });

    const [rows] = await db.execute(
      `SELECT a.id,
              TO_CHAR(r.rehearsal_date, 'YYYY-MM-DD') AS rehearsal_date,
              LEFT(r.start_time::text, 5) AS start_time,
              r.title, u.full_name, u.voice_section, a.actual_status, a.remarks
       FROM attendance a
       JOIN rehearsals r ON r.id = a.rehearsal_id
       JOIN users u ON u.id = a.user_id
       WHERE a.finalized_at IS NOT NULL
         AND r.rehearsal_date BETWEEN ?::date AND ?::date${statusSql}
       ORDER BY r.rehearsal_date, r.start_time, u.full_name
       LIMIT 5000`,
      params
    );

    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    res.json(
      rows.map((r) => ({
        ...r,
        weekday: names[new Date(`${r.rehearsal_date}T00:00:00Z`).getUTCDay()],
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to build the attendance list" });
  }
});

// POST /api/reports/export-log   (the CSV is built in the browser, so the client reports it)
router.post("/export-log", async (req, res) => {
  const { report } = req.body;
  if (!["attendance", "attendance-log", "repertoire", "inventory"].includes(report)) {
    return res.status(400).json({ message: "Invalid report" });
  }
  if (report === "inventory" && !["admin", "officer"].includes(req.user.role)) {
    return res.status(403).json({ message: "You do not have permission to do this" });
  }
  await logActivity(req, "EXPORT_REPORT", "report", null, `${report} report exported to CSV`);
  res.json({ message: "Logged" });
});

module.exports = router;