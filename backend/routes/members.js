const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms, requireRole("admin", "officer"));

const ROLES = ["admin", "officer", "secretary", "member", "librarian", "custodian"];
const VOICES = ["Soprano", "Alto", "Tenor", "Bass"];
const FIELDS = "id, full_name, email, role, voice_section, contact_number, status, created_at";

// Officers manage plain members. Admins manage everyone.
const canManage = (actor, targetRole) => actor.role === "admin" || targetRole === "member";
const emptyToNull = (v) => (v === "" || v === undefined ? null : v);

// GET /api/members?search=&voice_section=&status=&role=
router.get("/", async (req, res) => {
  try {
    const { search, voice_section, status, role } = req.query;
    let sql = `SELECT ${FIELDS} FROM users WHERE 1 = 1`;
    const params = [];

    if (search) {
      sql += " AND (full_name ILIKE ? OR email ILIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    if (voice_section) { sql += " AND voice_section = ?"; params.push(voice_section); }
    if (status) { sql += " AND status = ?"; params.push(status); }
    if (role) { sql += " AND role = ?"; params.push(role); }

    sql += " ORDER BY full_name ASC";
    const [rows] = await db.execute(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve members" });
  }
});

// GET /api/members/:id
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await db.execute(`SELECT ${FIELDS} FROM users WHERE id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Member not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve member" });
  }
});

// POST /api/members
router.post("/", async (req, res) => {
  try {
    const { full_name, email, password, contact_number } = req.body;
    const role = req.body.role || "member";
    const voice_section = emptyToNull(req.body.voice_section);

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: "Invalid email address" });
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    if (!ROLES.includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (voice_section && !VOICES.includes(voice_section)) return res.status(400).json({ message: "Invalid voice section" });
    if (!canManage(req.user, role)) return res.status(403).json({ message: "Only an admin can assign this role" });

    const [existing] = await db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", [email]);
    if (existing.length) return res.status(409).json({ message: "Email already registered" });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      `INSERT INTO users (full_name, email, password_hash, role, voice_section, contact_number)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [full_name, email, hash, role, voice_section, emptyToNull(contact_number)]
    );

    await logActivity(req, "CREATE", "member", result.insertId, `${full_name} (${role})`);
    res.status(201).json({ id: result.insertId, message: "Member created" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to create member" });
  }
});

// PUT /api/members/:id
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute("SELECT * FROM users WHERE id = ?", [id]);
    const target = rows[0];
    if (!target) return res.status(404).json({ message: "Member not found" });
    if (!canManage(req.user, target.role)) {
      return res.status(403).json({ message: "You cannot edit this account" });
    }

    const body = req.body;
    const full_name = body.full_name ?? target.full_name;
    const email = body.email ?? target.email;
    const role = body.role ?? target.role;
    const status = body.status ?? target.status;
    const voice_section = body.voice_section !== undefined ? emptyToNull(body.voice_section) : target.voice_section;
    const contact_number = body.contact_number !== undefined ? emptyToNull(body.contact_number) : target.contact_number;

    if (!full_name) return res.status(400).json({ message: "Name is required" });
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: "Invalid email address" });
    if (!ROLES.includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (!["active", "inactive"].includes(status)) return res.status(400).json({ message: "Invalid status" });
    if (voice_section && !VOICES.includes(voice_section)) return res.status(400).json({ message: "Invalid voice section" });

    if (role !== target.role) {
      if (req.user.role !== "admin") return res.status(403).json({ message: "Only an admin can change roles" });
      if (id === req.user.id) return res.status(400).json({ message: "You cannot change your own role" });
    }
    if (id === req.user.id && status === "inactive") {
      return res.status(400).json({ message: "You cannot deactivate your own account" });
    }

    const [dupe] = await db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id <> ?", [email, id]);
    if (dupe.length) return res.status(409).json({ message: "Email already in use" });

    await db.execute(
      `UPDATE users SET full_name = ?, email = ?, role = ?, status = ?, voice_section = ?, contact_number = ?
       WHERE id = ?`,
      [full_name, email, role, status, voice_section, contact_number, id]
    );

    if (body.password) {
      if (body.password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
      const hash = await bcrypt.hash(body.password, 10);
      await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [hash, id]);
      await logActivity(req, "RESET_PASSWORD", "member", id, full_name);
    }

    await logActivity(req, "UPDATE", "member", id, `${full_name} (${role}, ${status})`);
    res.json({ message: "Member updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to update member" });
  }
});

// DELETE /api/members/:id  (deactivates; history is kept)
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) return res.status(400).json({ message: "You cannot deactivate your own account" });

    const [rows] = await db.execute("SELECT full_name, role FROM users WHERE id = ?", [id]);
    if (!rows.length) return res.status(404).json({ message: "Member not found" });
    if (!canManage(req.user, rows[0].role)) return res.status(403).json({ message: "You cannot deactivate this account" });

    await db.execute("UPDATE users SET status = 'inactive' WHERE id = ?", [id]);
    await logActivity(req, "DEACTIVATE", "member", id, rows[0].full_name);
    res.json({ message: "Member deactivated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to deactivate member" });
  }
});

module.exports = router;