const express = require("express");
const db = require("../db");

const router = express.Router();

const VALID_CATEGORIES = ["problem", "suggestion", "compliment"];
const VALID_STATUSES = ["new", "under_review", "in_triage", "fixed", "wont_fix"];
const VALID_AREAS = [
  "Desktop Environment",
  "File Explorer",
  "Apps & Features",
  "Devices & Drivers",
  "Network & Internet",
  "Gaming",
  "Other",
];

function serializeFeedback(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    area: row.area,
    status: row.status,
    author: row.author,
    votes: row.votes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /api/feedback?status=&category=&area=&sort=votes|new&q=
router.get("/", (req, res) => {
  const { status, category, area, sort = "votes", q } = req.query;

  let sql = "SELECT * FROM feedback WHERE 1=1";
  const params = {};

  if (status && VALID_STATUSES.includes(status)) {
    sql += " AND status = @status";
    params.status = status;
  }
  if (category && VALID_CATEGORIES.includes(category)) {
    sql += " AND category = @category";
    params.category = category;
  }
  if (area && VALID_AREAS.includes(area)) {
    sql += " AND area = @area";
    params.area = area;
  }
  if (q) {
    sql += " AND (title LIKE @q OR description LIKE @q)";
    params.q = `%${q}%`;
  }

  sql += sort === "new" ? " ORDER BY created_at DESC" : " ORDER BY votes DESC, created_at DESC";

  const rows = db.prepare(sql).all(params);
  res.json(rows.map(serializeFeedback));
});

// GET /api/feedback/stats — quick counts for the dashboard header
router.get("/stats", (req, res) => {
  const total = db.prepare("SELECT COUNT(*) AS c FROM feedback").get().c;
  const byStatus = db.prepare("SELECT status, COUNT(*) AS c FROM feedback GROUP BY status").all();
  const byCategory = db.prepare("SELECT category, COUNT(*) AS c FROM feedback GROUP BY category").all();
  res.json({ total, byStatus, byCategory });
});

// GET /api/feedback/meta — valid enum values, so the frontend never hardcodes them
router.get("/meta", (req, res) => {
  res.json({ categories: VALID_CATEGORIES, statuses: VALID_STATUSES, areas: VALID_AREAS });
});

// GET /api/feedback/:id
router.get("/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM feedback WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Feedback not found" });

  const comments = db
    .prepare("SELECT id, author, body, created_at AS createdAt FROM comments WHERE feedback_id = ? ORDER BY created_at ASC")
    .all(req.params.id);

  res.json({ ...serializeFeedback(row), comments });
});

// POST /api/feedback
router.post("/", (req, res) => {
  const { title, description, category, area, author } = req.body;

  if (!title || !title.trim()) return res.status(400).json({ error: "Title is required" });
  if (!description || !description.trim()) return res.status(400).json({ error: "Description is required" });
  if (!VALID_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: `Category must be one of: ${VALID_CATEGORIES.join(", ")}` });
  }
  const resolvedArea = VALID_AREAS.includes(area) ? area : "Other";

  const info = db
    .prepare(
      "INSERT INTO feedback (title, description, category, area, author) VALUES (@title, @description, @category, @area, @author)"
    )
    .run({
      title: title.trim(),
      description: description.trim(),
      category,
      area: resolvedArea,
      author: author && author.trim() ? author.trim() : "Anonymous",
    });

  const row = db.prepare("SELECT * FROM feedback WHERE id = ?").get(info.lastInsertRowid);
  res.status(201).json(serializeFeedback(row));
});

// PATCH /api/feedback/:id/status  (admin-style status update)
router.patch("/:id/status", (req, res) => {
  const { status } = req.body;
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(", ")}` });
  }
  const result = db
    .prepare("UPDATE feedback SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: "Feedback not found" });
  const row = db.prepare("SELECT * FROM feedback WHERE id = ?").get(req.params.id);
  res.json(serializeFeedback(row));
});

// POST /api/feedback/:id/vote  { voterId }  — "I have the same problem", toggleable, one per voterId
router.post("/:id/vote", (req, res) => {
  const { voterId } = req.body;
  if (!voterId) return res.status(400).json({ error: "voterId is required" });

  const feedback = db.prepare("SELECT * FROM feedback WHERE id = ?").get(req.params.id);
  if (!feedback) return res.status(404).json({ error: "Feedback not found" });

  const existingVote = db
    .prepare("SELECT * FROM votes WHERE feedback_id = ? AND voter_id = ?")
    .get(req.params.id, voterId);

  let voted;
  db.exec("BEGIN");
  try {
    if (existingVote) {
      db.prepare("DELETE FROM votes WHERE feedback_id = ? AND voter_id = ?").run(req.params.id, voterId);
      db.prepare("UPDATE feedback SET votes = votes - 1 WHERE id = ?").run(req.params.id);
      voted = false; // vote removed
    } else {
      db.prepare("INSERT INTO votes (feedback_id, voter_id) VALUES (?, ?)").run(req.params.id, voterId);
      db.prepare("UPDATE feedback SET votes = votes + 1 WHERE id = ?").run(req.params.id);
      voted = true; // vote added
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  const row = db.prepare("SELECT * FROM feedback WHERE id = ?").get(req.params.id);
  res.json({ ...serializeFeedback(row), voted });
});

// POST /api/feedback/:id/comments
router.post("/:id/comments", (req, res) => {
  const { author, body } = req.body;
  if (!body || !body.trim()) return res.status(400).json({ error: "Comment body is required" });

  const feedback = db.prepare("SELECT id FROM feedback WHERE id = ?").get(req.params.id);
  if (!feedback) return res.status(404).json({ error: "Feedback not found" });

  const info = db
    .prepare("INSERT INTO comments (feedback_id, author, body) VALUES (?, ?, ?)")
    .run(req.params.id, author && author.trim() ? author.trim() : "Anonymous", body.trim());

  const comment = db
    .prepare("SELECT id, author, body, created_at AS createdAt FROM comments WHERE id = ?")
    .get(info.lastInsertRowid);

  res.status(201).json(comment);
});

// DELETE /api/feedback/:id
router.delete("/:id", (req, res) => {
  const result = db.prepare("DELETE FROM feedback WHERE id = ?").run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: "Feedback not found" });
  res.status(204).send();
});

module.exports = router;
