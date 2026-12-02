require("dotenv").config();
const bcrypt = require("bcrypt");
const db = require("./config/db");

const PASSWORD = "ChangeMe123!"; // development only, change after first login

const users = [
  ["Admin User", "admin@choirdesk.test", "admin", null],
  ["Olivia Officer", "officer@choirdesk.test", "officer", "Soprano"],
  ["Sam Secretary", "secretary@choirdesk.test", "secretary", "Alto"],
  ["Marco Member", "member@choirdesk.test", "member", "Tenor"],
];

(async () => {
  const hash = await bcrypt.hash(PASSWORD, 10);
  for (const [name, email, role, voice] of users) {
    const [exists] = await db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", [email]);
    if (exists.length) { console.log(`Skipped ${email} (already exists)`); continue; }
    await db.execute(
      "INSERT INTO users (full_name, email, password_hash, role, voice_section) VALUES (?, ?, ?, ?, ?)",
      [name, email, hash, role, voice]
    );
    console.log(`Created ${email}`);
  }
  await db.end();
})();