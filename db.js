const path = require('path');
const Database = require('better-sqlite3');

// Always point to student_tasks.db in the project root, regardless of working directory
const dbPath = path.join(__dirname, 'student_tasks.db');
const db = new Database(dbPath);
console.log('Connected to SQLite database at:', dbPath);

// Enable foreign key constraints for this connection
db.pragma('foreign_keys = ON');

// Create the Users and Tasks tables if they do not already exist
db.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS Tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(id)
  );
`);

console.log('Database tables (Users, Tasks) are ready.');

module.exports = db;

