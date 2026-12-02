const db = require("../config/db");

// Call this in every create/update/delete route and on login.
async function logActivity(req, action, entityType = null, entityId = null, details = null, userId = null) {
  try {
    await db.execute(
      `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId ?? req.user?.id ?? null, action, entityType, entityId, details, req.ip ?? null]
    );
  } catch (err) {
    // Logging must never break the actual request
    console.error("Activity log failed:", err.message);
  }
}

module.exports = logActivity;