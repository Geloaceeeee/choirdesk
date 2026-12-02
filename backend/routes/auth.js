const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireRole, requireTerms, CURRENT_TERMS_VERSION } = require("../middleware/auth");

const router = express.Router();

const publicUser = (u) => ({
  id: u.id,
  full_name: u.full_name,
  email: u.email,
  role: u.role,
  needs_terms: !u.accepted_terms_at || u.terms_version !== CURRENT_TERMS_VERSION,
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const [rows] = await db.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", [email]);
    const user = rows[0];
    const valid = user && (await bcrypt.compare(password, user.password_hash));

    if (!valid || user.status !== "active") {
      await logActivity(req, "LOGIN_FAILED", "user", user?.id ?? null, `Email: ${email}`, user?.id ?? null);
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: "8h" });
    await logActivity(req, "LOGIN", "user", user.id, null, user.id);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Login failed" });
  }
});

// GET /api/auth/me  (frontend uses this to restore a session after refresh)
router.get("/me", verifyToken, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// POST /api/auth/accept-terms
router.post("/accept-terms", verifyToken, async (req, res) => {
  try {
    await db.execute(
      "UPDATE users SET accepted_terms_at = LOCALTIMESTAMP, terms_version = ? WHERE id = ?",
      [CURRENT_TERMS_VERSION, req.user.id]
    );
    await logActivity(req, "ACCEPT_TERMS", "user", req.user.id, `Version ${CURRENT_TERMS_VERSION}`);
    res.json({ message: "Terms accepted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to save acceptance" });
  }
});

// POST /api/auth/register  (admin or officer creates accounts)
router.post("/register", verifyToken, requireRole("admin", "officer"), async (req, res) => {
  try {
    const { full_name, email, password, role = "member", voice_section = null } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: "Invalid email address" });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }
    if (!["admin", "officer", "secretary", "member"].includes(role)) {
      return res.status(400).json({ message: "Invalid role" });
    }
    // Only admins may create non-member accounts
    if (role !== "member" && req.user.role !== "admin") {
      return res.status(403).json({ message: "Only an admin can assign this role" });
    }

    const [existing] = await db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", [email]);
    if (existing.length) return res.status(409).json({ message: "Email already registered" });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      `INSERT INTO users (full_name, email, password_hash, role, voice_section)
       VALUES (?, ?, ?, ?, ?)`,
      [full_name, email, hash, role, voice_section]
    );

    await logActivity(req, "CREATE", "user", result.insertId, `${full_name} (${role})`);
    res.status(201).json({ id: result.insertId, message: "Account created" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to create account" });
  }
});

// GET /api/auth/profile
router.get("/profile", verifyToken, requireTerms, async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT full_name, email, role, voice_section, contact_number FROM users WHERE id = ?",
      [req.user.id]
    );
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load your profile" });
  }
});

// PUT /api/auth/profile  (own name and contact number only)
router.put("/profile", verifyToken, requireTerms, async (req, res) => {
  try {
    const full_name = String(req.body.full_name ?? "").trim();
    const contact_number = String(req.body.contact_number ?? "").trim() || null;

    if (!full_name) return res.status(400).json({ message: "Name is required" });
    if (full_name.length > 150) return res.status(400).json({ message: "Name is too long" });
    if (contact_number && contact_number.length > 30) return res.status(400).json({ message: "Contact number is too long" });

    await db.execute("UPDATE users SET full_name = ?, contact_number = ? WHERE id = ?", [
      full_name, contact_number, req.user.id,
    ]);
    await logActivity(req, "UPDATE_PROFILE", "user", req.user.id, full_name);
    res.json({ full_name, contact_number, message: "Profile updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to update your profile" });
  }
});

// POST /api/auth/change-password
router.post("/change-password", verifyToken, requireTerms, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ message: "Current and new password are required" });
    }
    if (new_password.length < 8) {
      return res.status(400).json({ message: "New password must be at least 8 characters" });
    }

    const [rows] = await db.execute("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
    if (!(await bcrypt.compare(current_password, rows[0].password_hash))) {
      await logActivity(req, "CHANGE_PASSWORD_FAILED", "user", req.user.id, "Wrong current password");
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    const hash = await bcrypt.hash(new_password, 10);
    await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [hash, req.user.id]);
    await logActivity(req, "CHANGE_PASSWORD", "user", req.user.id);
    res.json({ message: "Password changed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to change your password" });
  }
});

module.exports = router;