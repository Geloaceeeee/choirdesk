const jwt = require("jsonwebtoken");
const db = require("../config/db");

const CURRENT_TERMS_VERSION = "1.0";

async function verifyToken(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // Load the user fresh so role changes and deactivation apply immediately
    const [rows] = await db.execute(
      `SELECT id, full_name, email, role, status, accepted_terms_at, terms_version
       FROM users WHERE id = ?`,
      [payload.id]
    );
    if (!rows.length || rows[0].status !== "active") {
      return res.status(401).json({ message: "Account not available" });
    }
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to do this" });
    }
    next();
  };
}

function requireTerms(req, res, next) {
  const u = req.user;
  if (!u.accepted_terms_at || u.terms_version !== CURRENT_TERMS_VERSION) {
    return res.status(403).json({ message: "Terms and Conditions must be accepted", code: "TERMS_REQUIRED" });
  }
  next();
}

module.exports = { verifyToken, requireRole, requireTerms, CURRENT_TERMS_VERSION };