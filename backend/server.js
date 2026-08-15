const express = require("express");
const cors = require("cors");
const path = require("path");
const feedbackRoutes = require("./routes/feedback");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Serve the frontend as static files so the whole app runs from one server
app.use(express.static(path.join(__dirname, "..", "frontend")));

app.use("/api/feedback", feedbackRoutes);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Fallback to index.html for the SPA
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
});

app.listen(PORT, () => {
  console.log(`Feedback Hub API running on http://localhost:${PORT}`);
});
