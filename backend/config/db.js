const { Pool, types } = require("pg");

// Keep numbers and dates in the same shapes the MySQL version returned
types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint: COUNT and SUM
types.setTypeParser(1700, (v) => parseFloat(v)); // numeric
types.setTypeParser(1082, (v) => v); // DATE as "YYYY-MM-DD"
types.setTypeParser(1114, (v) => v); // TIMESTAMP as plain text

const pool = new Pool({
  connectionString: process.env.SUPABASE_DB_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,
});

// Rehearsal times are Philippine local time
pool.on("connect", (client) => client.query("SET TIME ZONE 'Asia/Manila'"));
pool.on("error", (err) => console.error("Database pool error:", err.message));

// Tables whose INSERTs should hand back the new id (MySQL's insertId)
const ID_TABLES = new Set([
  "users", "rehearsals", "music_pieces", "attendance",
  "inventory_items", "inventory_sizes", "activity_logs",
]);

// Turns MySQL-style "?" placeholders into Postgres "$1, $2, ..."
function prepare(sql) {
  let text = sql.trim().replace(/;$/, "");
  const m = /^INSERT\s+INTO\s+(\w+)/i.exec(text);
  const wantsId = !!m && ID_TABLES.has(m[1].toLowerCase()) && !/\bRETURNING\b/i.test(text);
  if (wantsId) text += " RETURNING id";
  let i = 0;
  text = text.replace(/\?/g, () => `$${++i}`);
  return { text, wantsId };
}

// Returns [rows] for SELECT and [{ insertId, affectedRows }] for the rest, like mysql2
async function run(target, sql, params = []) {
  const { text, wantsId } = prepare(sql);
  const result = await target.query(text, params);
  if (wantsId) return [{ insertId: result.rows[0]?.id, affectedRows: result.rowCount }];
  if (result.command === "SELECT") return [result.rows];
  return [{ affectedRows: result.rowCount }];
}

module.exports = {
  execute: (sql, params) => run(pool, sql, params),
  query: (sql, params) => run(pool, sql, params),
  async getConnection() {
    const client = await pool.connect();
    return {
      execute: (sql, params) => run(client, sql, params),
      query: (sql, params) => run(client, sql, params),
      beginTransaction: () => client.query("BEGIN"),
      commit: () => client.query("COMMIT"),
      rollback: () => client.query("ROLLBACK"),
      release: () => client.release(),
    };
  },
  end: () => pool.end(),
};