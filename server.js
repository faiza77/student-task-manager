require('dotenv').config();
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();

// Change this port if VS Code Live Server runs on a different port (e.g., 5500 or 5501)
const LIVE_SERVER_PORT = 5500;
const LIVE_SERVER_ORIGIN = `http://127.0.0.1:${LIVE_SERVER_PORT}`;

// Parse incoming JSON request bodies
app.use(express.json());

// Allow requests with cookies/sessions from the Live Server frontend origin
app.use(
  cors({
    origin: LIVE_SERVER_ORIGIN,
    credentials: true,
  })
);

// Configure session middleware for tracking logged-in users across requests
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-fallback-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false, // Set to true only in production over HTTPS
    },
  })
);

// Health-check endpoint to verify the backend server is running
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Student Task Manager backend is running' });
});

// Simple email format check
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Register a new user account
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.',
      });
    }

    const cleanedName = String(name).trim();
    const cleanedEmail = String(email).trim().toLowerCase();
    const rawPassword = String(password);

    if (!cleanedName) {
      return res.status(400).json({
        message: 'Name cannot be empty.',
      });
    }

    if (!isValidEmail(cleanedEmail)) {
      return res.status(400).json({
        message: 'Please enter a valid email address.',
      });
    }

    if (rawPassword.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long.',
      });
    }

    // Check if a user with this email already exists (better-sqlite3 is synchronous)
    const existingUser = db
      .prepare('SELECT id FROM Users WHERE email = ?')
      .get(cleanedEmail);

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with that email already exists.',
      });
    }

    // Hash the password asynchronously before storing it
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    // Insert the new user using a parameterized query
    const insertStmt = db.prepare(
      'INSERT INTO Users (name, email, password_hash) VALUES (?, ?, ?)'
    );
    const result = insertStmt.run(cleanedName, cleanedEmail, passwordHash);

    return res.status(201).json({
      message: 'User registered successfully.',
      user: {
        id: result.lastInsertRowid,
        name: cleanedName,
        email: cleanedEmail,
      },
    });
  } catch (err) {
    console.error('Error registering user:', err);
    return res.status(500).json({
      message: 'Internal server error while registering user.',
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
