const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const db = new DatabaseSync(path.join(__dirname, "feedback.db"));
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('problem', 'suggestion', 'compliment')),
    area TEXT NOT NULL DEFAULT 'Other',
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'under_review', 'in_triage', 'fixed', 'wont_fix')),
    author TEXT NOT NULL DEFAULT 'Anonymous',
    votes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS votes (
    feedback_id INTEGER NOT NULL,
    voter_id TEXT NOT NULL,
    PRIMARY KEY (feedback_id, voter_id),
    FOREIGN KEY (feedback_id) REFERENCES feedback(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    feedback_id INTEGER NOT NULL,
    author TEXT NOT NULL DEFAULT 'Anonymous',
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (feedback_id) REFERENCES feedback(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);
  CREATE INDEX IF NOT EXISTS idx_feedback_category ON feedback(category);
  CREATE INDEX IF NOT EXISTS idx_comments_feedback ON comments(feedback_id);
`);

// Seed with realistic Windows-flavored entries if the table is empty
const count = db.prepare("SELECT COUNT(*) AS c FROM feedback").get().c;
if (count === 0) {
  const insert = db.prepare(`
    INSERT INTO feedback (title, description, category, area, status, author, votes, created_at)
    VALUES (@title, @description, @category, @area, @status, @author, @votes, datetime('now', @offset))
  `);
  const seed = [
    {
      title: "Start menu resize karne ka option do",
      description: "Start menu ki height fixed hai, resize nahi hota. Bahut saare pinned apps hone par scroll karna padta hai jo slow lagta hai.",
      category: "suggestion",
      area: "Desktop Environment",
      status: "under_review",
      author: "Riya",
      votes: 214,
      offset: "-6 days",
    },
    {
      title: "File Explorer search 2 baar click karne pe crash",
      description: "Search box mein fast type karke turant Enter dabao to Explorer 'not responding' ho jaata hai. Restart karna padta hai.",
      category: "problem",
      area: "File Explorer",
      status: "in_triage",
      author: "Aman",
      votes: 87,
      offset: "-3 days",
    },
    {
      title: "Naya Snap Layouts feature bahut helpful hai",
      description: "Windows 11 ka snap layout feature multitasking ko bahut easy bana deta hai. Great job by the team!",
      category: "compliment",
      area: "Desktop Environment",
      status: "new",
      author: "Priya",
      votes: 42,
      offset: "-1 days",
    },
    {
      title: "Taskbar reboot ke baad transparent ho jaata hai",
      description: "Restart ke baad taskbar ka background transparent ho jaata hai jab tak Explorer.exe manually restart na karo.",
      category: "problem",
      area: "Desktop Environment",
      status: "new",
      author: "Karan",
      votes: 63,
      offset: "-2 days",
    },
    {
      title: "Widgets panel mein custom RSS feeds add karne do",
      description: "Abhi widgets panel mein sirf preset news sources dikhte hain. Apni khud ki RSS feed add karne ka option chahiye.",
      category: "suggestion",
      area: "Apps & Features",
      status: "wont_fix",
      author: "Neha",
      votes: 29,
      offset: "-10 days",
    },
    {
      title: "Bluetooth headset baar baar disconnect ho jaata hai",
      description: "Latest update ke baad Bluetooth audio devices har 2-3 minute mein automatically disconnect ho jaate hain.",
      category: "problem",
      area: "Devices & Drivers",
      status: "under_review",
      author: "Sameer",
      votes: 156,
      offset: "-4 days",
    },
  ];
  db.exec("BEGIN");
  try {
    seed.forEach((r) => insert.run(r));
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

module.exports = db;
