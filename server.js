const express = require("express");
const multer = require("multer");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
const twilio = require("twilio");
const path = require("path");

// === Twilio Setup (replace with your real credentials) ===
const accountSid = "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxx"; // from Twilio console
const authToken = "your_auth_token_here";            // from Twilio console
const client = new twilio(accountSid, authToken);

// === Express Setup ===
const app = express();
app.use(cors());
app.use(express.static("public"));

// === File Upload Setup ===
const upload = multer({ dest: "uploads/" });

// === SQLite Setup ===
const db = new sqlite3.Database("db.sqlite");

db.run(`CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT,
  description TEXT,
  image TEXT,
  lat REAL,
  lon REAL,
  mobile TEXT,
  status TEXT DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)`);

// === Submit a Report ===
app.post("/api/report", upload.single("image"), (req, res) => {
  const { category, description, lat, lon, mobile } = req.body;
  const image = req.file ? req.file.filename : null;

  db.run(
    `INSERT INTO reports (category, description, image, lat, lon, mobile) VALUES (?, ?, ?, ?, ?, ?)`,
    [category, description, image, lat, lon, mobile],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });

      // ✅ Send "Thank you" SMS
      if (mobile) {
        client.messages
          .create({
            body: "✅ Thank you for your report. When it is verified, your points will be added to your account.",
            from: "+1234567890",   // replace with your Twilio number
            to: "+91" + mobile
          })
          .then(msg => console.log("SMS sent:", msg.sid))
          .catch(err => console.error("SMS error:", err));
      }

      res.json({ success: true, ticketId: this.lastID });
    }
  );
});

// === Get All Reports (Admin Dashboard) ===
app.get("/api/reports", (req, res) => {
  db.all(`SELECT * FROM reports ORDER BY created_at DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// === Verify Report (Admin) ===
app.post("/api/verify/:id", (req, res) => {
  const id = req.params.id;

  db.get(`SELECT mobile FROM reports WHERE id = ?`, [id], (err, row) => {
    if (err || !row) return res.status(404).json({ error: "Report not found" });

    db.run(`UPDATE reports SET status = 'Verified' WHERE id = ?`, [id], function (err2) {
      if (err2) return res.status(500).json({ error: err2.message });

      // ✅ Send "Verified" SMS
      if (row.mobile) {
        client.messages
          .create({
            body: "✅ Your report has been verified. Points have been added to your account.",
            from: "+1234567890",   // Twilio number
            to: "+91" + row.mobile
          })
          .then(msg => console.log("Verification SMS sent:", msg.sid))
          .catch(err => console.error("SMS error:", err));
      }

      res.json({ success: true });
    });
  });
});

// === Count Reports ===
app.get("/api/count", (req, res) => {
  db.get(`SELECT COUNT(*) as count FROM reports`, [], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ count: row.count });
  });
});

// === Serve Frontend (index.html, admin.html) ===
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/admin.html", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// === Start Server ===
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
