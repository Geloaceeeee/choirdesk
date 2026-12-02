require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const db = require("./config/db");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET is missing or too short (use at least 32 random characters).");
  process.exit(1);
}

const app = express();

// Only set this when the API sits behind a host's proxy (see the .env note below).
// If it is wrong, every visitor can look like one IP address.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json({ limit: "100kb" }));

// Only failed logins count, so a shared college Wi-Fi is not locked out by normal use
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many failed login attempts. Please try again in 15 minutes." },
});
app.use("/api/auth/login", loginLimiter);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please slow down." },
});
app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => {
  res.json({ message: "ChoirDesk API is running" });
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/members", require("./routes/members"));
app.use("/api/repertoire", require("./routes/repertoire"));
app.use("/api/rehearsals", require("./routes/rehearsals"));
app.use("/api/attendance", require("./routes/attendance"));
app.use("/api/inventory", require("./routes/inventory"));
app.use("/api/logs", require("./routes/logs"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/dashboard", require("./routes/dashboard"));
app.use("/api/schedule", require("./routes/schedule"));

app.use("/api", (req, res) => res.status(404).json({ message: "Not found" }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
  try {
    await db.query("SELECT 1");
    console.log(`Server running on port ${PORT}, database connected`);
  } catch (err) {
    console.error("Database connection failed:", err.message);
  }
});