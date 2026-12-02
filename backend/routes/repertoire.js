const express = require("express");
const db = require("../config/db");
const logActivity = require("../utils/logActivity");
const { verifyToken, requireTerms, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(verifyToken, requireTerms); // every signed-in user can read

const canEdit = requireRole("admin", "officer", "librarian"); // only these can write
const emptyToNull = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());
const isHttpUrl = (v) => /^https?:\/\/\S+$/i.test(v);

function validate(body) {
  const title = emptyToNull(body.title);
  const file_url = emptyToNull(body.file_url);
  if (!title) return { error: "Title is required" };
  if (file_url && !isHttpUrl(file_url)) return { error: "Sheet music link must start with http:// or https://" };
  return {
    data: {
      title,
      composer: emptyToNull(body.composer),
      voicing: emptyToNull(body.voicing),
      language: emptyToNull(body.language),
      category: emptyToNull(body.category),
      file_url,
    },
  };
}

// GET /api/repertoire/filters  (must come before /:id)
router.get("/filters", async (req, res) => {
  try {
    const [cats] = await db.execute("SELECT DISTINCT category FROM music_pieces WHERE category IS NOT NULL ORDER BY category");
    const [langs] = await db.execute("SELECT DISTINCT language FROM music_pieces WHERE language IS NOT NULL ORDER BY language");
    res.json({ categories: cats.map((r) => r.category), languages: langs.map((r) => r.language) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to load filters" });
  }
});

// GET /api/repertoire?search=&category=&language=
router.get("/", async (req, res) => {
  try {
    const { search, category, language } = req.query;
    let sql = "SELECT * FROM music_pieces WHERE 1 = 1";
    const params = [];

    if (search) {
      sql += " AND (title ILIKE ? OR composer ILIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    if (category) { sql += " AND category = ?"; params.push(category); }
    if (language) { sql += " AND language = ?"; params.push(language); }

    sql += " ORDER BY title ASC";
    const [rows] = await db.execute(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve repertoire" });
  }
});

// GET /api/repertoire/:id
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT * FROM music_pieces WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Piece not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve piece" });
  }
});

// POST /api/repertoire
router.post("/", canEdit, async (req, res) => {
  try {
    const { data, error } = validate(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.execute(
      `INSERT INTO music_pieces (title, composer, voicing, language, category, file_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [data.title, data.composer, data.voicing, data.language, data.category, data.file_url]
    );
    await logActivity(req, "CREATE", "music_piece", result.insertId, data.title);
    res.status(201).json({ id: result.insertId, message: "Piece added" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to add piece" });
  }
});

// PUT /api/repertoire/:id
router.put("/:id", canEdit, async (req, res) => {
  try {
    const { data, error } = validate(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.execute(
      `UPDATE music_pieces
       SET title = ?, composer = ?, voicing = ?, language = ?, category = ?, file_url = ?
       WHERE id = ?`,
      [data.title, data.composer, data.voicing, data.language, data.category, data.file_url, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ message: "Piece not found" });

    await logActivity(req, "UPDATE", "music_piece", Number(req.params.id), data.title);
    res.json({ message: "Piece updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to update piece" });
  }
});

// DELETE /api/repertoire/:id
router.delete("/:id", canEdit, async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT title FROM music_pieces WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Piece not found" });

    // rehearsal_pieces rows cascade; attendance records are not affected
    await db.execute("DELETE FROM music_pieces WHERE id = ?", [req.params.id]);
    await logActivity(req, "DELETE", "music_piece", Number(req.params.id), rows[0].title);
    res.json({ message: "Piece deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to delete piece" });
  }
});

module.exports = router;