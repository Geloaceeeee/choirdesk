const express = require("express");
const db = require("../config/db");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms, requireRole("admin"));

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");

// GET /api/logs/filters
router.get("/filters", async (req, res) => {
  try {
    const [actions] = await db.execute("SELECT DISTINCT action FROM activity_logs ORDER BY action");
    const [users] = await db.execute(
      `SELECT DISTINCT u.id, u.full_name
       FROM activity_logs l JOIN users u ON u.id = l.user_id
       ORDER BY u.full_name`
    );
    res.json({ actions: actions.map((a) => a.action), users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load filters" });
  }
});

// GET /api/logs?page=&limit=&user_id=&action=&search=&from=&to=
router.get("/", async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const offset = (page - 1) * limit;
    const { user_id, action, search, from, to } = req.query;

    let where = " WHERE 1 = 1";
    const params = [];

    if (user_id) {
      const uid = Number(user_id);
      if (!Number.isInteger(uid)) return res.status(400).json({ message: "Invalid user" });
      where += " AND l.user_id = ?";
      params.push(uid);
    }
    if (action) { where += " AND l.action = ?"; params.push(action); }
    if (search) {
      where += " AND (l.details ILIKE ? OR l.entity_type ILIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    if (from) {
      if (!isDate(from)) return res.status(400).json({ message: "Invalid start date" });
      where += " AND l.created_at >= ?::date";
      params.push(from);
    }
    if (to) {
      if (!isDate(to)) return res.status(400).json({ message: "Invalid end date" });
      where += " AND l.created_at < (?::date + INTERVAL '1 day')";
      params.push(to);
    }

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) AS total FROM activity_logs l${where}`,
      params
    );

    // limit and offset are validated integers, so they are safe to inline
    const [rows] = await db.execute(
      `SELECT l.id, l.action, l.entity_type, l.entity_id, l.details, l.ip_address,
              TO_CHAR(l.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at,
              u.full_name AS user_name
       FROM activity_logs l
       LEFT JOIN users u ON u.id = l.user_id
       ${where}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({ rows, total: Number(total), page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve activity logs" });
  }
});

module.exports = router;