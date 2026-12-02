const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms, requireRole("admin", "officer", "custodian"));

const TYPES = ["Costume", "Equipment"];
const CONDITIONS = ["Good", "Fair", "Needs Repair", "Retired"];
const emptyToNull = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());
const isCount = (n) => Number.isInteger(n) && n >= 0;

function validate(body) {
  const name = emptyToNull(body.name);
  const item_type = body.item_type;
  const item_condition = body.item_condition || "Good";

  if (!name) return { error: "Item name is required" };
  if (!TYPES.includes(item_type)) return { error: "Invalid item type" };
  if (!CONDITIONS.includes(item_condition)) return { error: "Invalid condition" };

  const rawSizes = Array.isArray(body.sizes) ? body.sizes : [];
  let quantity_total, quantity_available;
  const sizes = [];

  if (rawSizes.length) {
    const seen = new Set();
    for (const s of rawSizes) {
      const label = String(s.size ?? "").trim();
      const total = Number(s.quantity_total);
      const available = Number(s.quantity_available);
      if (!label) return { error: "Every size row needs a size label" };
      if (label.length > 30) return { error: `Size "${label}" is too long (30 characters max)` };
      if (seen.has(label.toLowerCase())) return { error: `Size "${label}" is listed more than once` };
      if (!isCount(total) || !isCount(available)) return { error: `Quantities for "${label}" must be whole numbers, 0 or more` };
      if (available > total) return { error: `Available for "${label}" cannot be more than its total` };
      seen.add(label.toLowerCase());
      sizes.push({ size: label, quantity_total: total, quantity_available: available });
    }
    // Item totals come from the size rows
    quantity_total = sizes.reduce((sum, s) => sum + s.quantity_total, 0);
    quantity_available = sizes.reduce((sum, s) => sum + s.quantity_available, 0);
  } else {
    quantity_total = Number(body.quantity_total);
    quantity_available = Number(body.quantity_available);
    if (!isCount(quantity_total)) return { error: "Total quantity must be a whole number, 0 or more" };
    if (!isCount(quantity_available)) return { error: "Available quantity must be a whole number, 0 or more" };
    if (quantity_available > quantity_total) return { error: "Available quantity cannot be more than the total" };
  }

  return {
    data: { name, item_type, item_condition, quantity_total, quantity_available, notes: emptyToNull(body.notes), sizes },
  };
}

async function saveSizes(conn, itemId, sizes) {
  await conn.execute("DELETE FROM inventory_sizes WHERE item_id = ?", [itemId]);
  for (const s of sizes) {
    await conn.execute(
      "INSERT INTO inventory_sizes (item_id, size, quantity_total, quantity_available) VALUES (?, ?, ?, ?)",
      [itemId, s.size, s.quantity_total, s.quantity_available]
    );
  }
}

async function attachSizes(items) {
  if (!items.length) return items;
  const [sizes] = await db.execute(
    `SELECT id, item_id, size, quantity_total, quantity_available
     FROM inventory_sizes
     WHERE item_id IN (${items.map(() => "?").join(",")})
     ORDER BY id`,
    items.map((i) => i.id)
  );
  const byItem = {};
  for (const s of sizes) (byItem[s.item_id] ||= []).push(s);
  return items.map((i) => ({ ...i, sizes: byItem[i.id] || [] }));
}

// GET /api/inventory?search=&item_type=&condition=
router.get("/", async (req, res) => {
  try {
    const { search, item_type, condition } = req.query;
    let sql = "SELECT * FROM inventory_items WHERE 1 = 1";
    const params = [];

    if (search) {
      sql += ` AND (name ILIKE ? OR EXISTS (
                 SELECT 1 FROM inventory_sizes s
                 WHERE s.item_id = inventory_items.id AND s.size ILIKE ?))`;
      params.push(`%${search}%`, `%${search}%`);
    }
    if (item_type) { sql += " AND item_type = ?"; params.push(item_type); }
    if (condition) { sql += " AND item_condition = ?"; params.push(condition); }

    sql += " ORDER BY item_type ASC, name ASC";
    const [rows] = await db.execute(sql, params);
    res.json(await attachSizes(rows));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve inventory" });
  }
});

// GET /api/inventory/:id
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT * FROM inventory_items WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Item not found" });
    res.json((await attachSizes(rows))[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve item" });
  }
});

// POST /api/inventory
router.post("/", async (req, res) => {
  const { data, error } = validate(req.body);
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      `INSERT INTO inventory_items
       (name, item_type, quantity_total, quantity_available, item_condition, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [data.name, data.item_type, data.quantity_total, data.quantity_available, data.item_condition, data.notes]
    );
    await saveSizes(conn, result.insertId, data.sizes);
    await conn.commit();

    await logActivity(req, "CREATE", "inventory_item", result.insertId,
      `${data.name} (${data.item_type}, qty ${data.quantity_total}, ${data.sizes.length} sizes)`);
    res.status(201).json({ id: result.insertId, message: "Item added" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to add item" });
  } finally {
    conn.release();
  }
});

// PUT /api/inventory/:id
router.put("/:id", async (req, res) => {
  const { data, error } = validate(req.body);
  if (error) return res.status(400).json({ message: error });

  const conn = await db.getConnection();
  try {
    const [exists] = await conn.execute("SELECT id FROM inventory_items WHERE id = ?", [req.params.id]);
    if (!exists.length) return res.status(404).json({ message: "Item not found" });

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE inventory_items
       SET name = ?, item_type = ?, quantity_total = ?, quantity_available = ?,
           item_condition = ?, notes = ?
       WHERE id = ?`,
      [data.name, data.item_type, data.quantity_total, data.quantity_available, data.item_condition, data.notes, req.params.id]
    );
    await saveSizes(conn, req.params.id, data.sizes);
    await conn.commit();

    await logActivity(req, "UPDATE", "inventory_item", Number(req.params.id),
      `${data.name} (${data.item_condition}, ${data.quantity_available}/${data.quantity_total}, ${data.sizes.length} sizes)`);
    res.json({ message: "Item updated" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Unable to update item" });
  } finally {
    conn.release();
  }
});

// DELETE /api/inventory/:id  (size rows are removed automatically)
router.delete("/:id", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT name FROM inventory_items WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Item not found" });

    await db.execute("DELETE FROM inventory_items WHERE id = ?", [req.params.id]);
    await logActivity(req, "DELETE", "inventory_item", Number(req.params.id), rows[0].name);
    res.json({ message: "Item deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to delete item" });
  }
});

module.exports = router;