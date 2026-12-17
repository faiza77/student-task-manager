require('dotenv').config();
const express = require('express');
const cors = require('cors');
const session = require('express-session');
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

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});