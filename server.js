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

// Log in an existing user
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Ensure both email and password are provided as strings
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Email and password are required and must be strings.',
      });
    }

    const cleanedEmail = email.trim().toLowerCase();

    if (!cleanedEmail || !password) {
      return res.status(400).json({
        message: 'Email and password cannot be empty.',
      });
    }

    // Look up the user by normalized email (better-sqlite3 is synchronous)
    const user = db
      .prepare('SELECT id, name, email, password_hash FROM Users WHERE email = ?')
      .get(cleanedEmail);

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Compare the plain-text password with the stored bcrypt hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Regenerate the session to prevent session fixation attacks before logging in
    req.session.regenerate((err) => {
      if (err) {
        console.error('Error regenerating session:', err);
        return res.status(500).json({
          message: 'Internal server error while creating session.',
        });
      }

      // Store the logged-in user's ID in the new session
      req.session.userId = user.id;

      // Save the session explicitly before sending the response
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('Error saving session:', saveErr);
          return res.status(500).json({
            message: 'Internal server error while saving session.',
          });
        }

        return res.status(200).json({
          message: 'Login successful.',
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
          },
        });
      });
    });
  } catch (err) {
    console.error('Error logging in user:', err);
    return res.status(500).json({
      message: 'Internal server error while logging in.',
    });
  }
});

// Get the currently logged-in user's details
app.get('/api/me', (req, res) => {
  try {
    // Check if the user has an active session
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        message: 'Not logged in. Please log in first.',
      });
    }

    // Fetch only safe user fields using a parameterized query
    const user = db
      .prepare('SELECT id, name, email FROM Users WHERE id = ?')
      .get(req.session.userId);

    // If the user no longer exists in the database, destroy the invalid session
    if (!user) {
      return req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error('Error destroying invalid session:', destroyErr);
        }

        res.clearCookie('connect.sid', {
          httpOnly: true,
          sameSite: 'lax',
          secure: false,
          path: '/',
        });

        return res.status(401).json({
          message: 'Session is invalid. Please log in again.',
        });
      });
    }

    // Return the safe user details
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (err) {
    console.error('Error fetching current user:', err);
    return res.status(500).json({
      message: 'Internal server error while fetching current user.',
    });
  }
});

// Log out the currently logged-in user
app.post('/api/logout', (req, res) => {
  // Destroy the session on the server
  req.session.destroy((err) => {
    if (err) {
      console.error('Error destroying session during logout:', err);
      return res.status(500).json({
        message: 'Internal server error while logging out.',
      });
    }

    // Clear the session cookie using the default name and matching cookie options
    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
    });

    return res.status(200).json({
      message: 'Logout successful.',
    });
  });
});

// Create one or multiple tasks for the currently logged-in user
app.post('/api/tasks', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        message: 'Not logged in. Please log in to add a task.',
      });
    }

    // Always get the task owner's ID from the session, never from req.body
    const userId = req.session.userId;
    const body = req.body;

    // Make sure the request body is a JSON object
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        message: 'Invalid request body. Send a single task object or a tasks array.',
      });
    }

    // Reusable parameterized SQL statements (status defaults to 'Pending')
    const insertStmt = db.prepare(
      'INSERT INTO Tasks (user_id, title, description) VALUES (?, ?, ?)'
    );
    const selectStmt = db.prepare(
      'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ?'
    );

    // Helper function to validate and clean a single task object
    function validateTask(task) {
      if (!task || typeof task !== 'object' || Array.isArray(task)) {
        return { error: 'Each task must be an object with a title.' };
      }

      if (typeof task.title !== 'string' || !task.title.trim()) {
        return { error: 'Task title is required and cannot be empty.' };
      }

      if (
        task.description !== undefined &&
        task.description !== null &&
        typeof task.description !== 'string'
      ) {
        return { error: 'Task description must be a string.' };
      }

      return {
        cleanedTask: {
          title: task.title.trim(),
          description:
            typeof task.description === 'string'
              ? task.description.trim() || null
              : null,
        },
      };
    }

    // Case 1: Multiple tasks ({ tasks: [...] })
    if (body.tasks !== undefined) {
      if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
        return res.status(400).json({
          message: 'tasks must be a non-empty array.',
        });
      }

      // Validate all tasks before inserting anything into the database
      const cleanedTasks = [];
      for (let i = 0; i < body.tasks.length; i++) {
        const { cleanedTask, error } = validateTask(body.tasks[i]);
        if (error) {
          return res.status(400).json({
            message: `Task ${i + 1}: ${error}`,
          });
        }
        cleanedTasks.push(cleanedTask);
      }

      // Insert all tasks in a transaction so either all are saved or none are saved
      const insertManyTasks = db.transaction((taskList) => {
        const createdTasks = [];

        for (const task of taskList) {
          const result = insertStmt.run(userId, task.title, task.description);
          const newTask = selectStmt.get(result.lastInsertRowid);
          createdTasks.push(newTask);
        }

        return createdTasks;
      });

      const createdTasks = insertManyTasks(cleanedTasks);

      return res.status(201).json({
        message: `${createdTasks.length} ${createdTasks.length === 1 ? 'task' : 'tasks'} created successfully.`,
        tasks: createdTasks,
      });
    }

    // Case 2: Single task ({ title, description })
    const { cleanedTask, error } = validateTask(body);
    if (error) {
      return res.status(400).json({
        message: error,
      });
    }

    const result = insertStmt.run(userId, cleanedTask.title, cleanedTask.description);
    const newTask = selectStmt.get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Task created successfully.',
      task: newTask,
    });
  } catch (err) {
    console.error('Error creating task:', err);
    return res.status(500).json({
      message: 'Internal server error while creating task.',
    });
  }
});

// Get all tasks for the currently logged-in user (newest first)
app.get('/api/tasks', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        message: 'Not logged in. Please log in to view your tasks.',
      });
    }

    // Always filter tasks using the logged-in user's ID from the session
    const userId = req.session.userId;

    // Fetch only this user's tasks, ordered newest first
    const tasks = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE user_id = ? ORDER BY created_at DESC, id DESC'
      )
      .all(userId);

    // Returns a JSON array (empty array [] if the user has no tasks)
    return res.status(200).json(tasks);
  } catch (err) {
    console.error('Error fetching tasks:', err);
    return res.status(500).json({
      message: 'Internal server error while fetching tasks.',
    });
  }
});

// Update one task belonging to the currently logged-in user
app.put('/api/tasks/:id', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        message: 'Not logged in. Please log in to update a task.',
      });
    }

    const userId = req.session.userId;
    const rawId = req.params.id;

    // Validate that the task ID from the URL is a positive integer
    if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(Number(rawId)) || Number(rawId) <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.',
      });
    }

    const taskId = Number(rawId);
    const body = req.body;

    // Make sure the request body is a JSON object
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        message: 'Invalid request body. Please send a JSON object.',
      });
    }

    const { title, description, status } = body;

    // Validate that the title is a non-empty string
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        message: 'Task title is required and cannot be empty.',
      });
    }

    // Validate that description is a string if it is provided
    if (description !== undefined && description !== null && typeof description !== 'string') {
      return res.status(400).json({
        message: 'Task description must be a string.',
      });
    }

    // Allow only the three valid task statuses
    const allowedStatuses = ['Pending', 'In Progress', 'Completed'];
    if (typeof status !== 'string' || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: 'Status must be one of: Pending, In Progress, Completed.',
      });
    }

    const cleanedTitle = title.trim();
    const cleanedDescription =
      typeof description === 'string' ? description.trim() || null : null;

    // Update the task only if both the task ID and logged-in user ID match
    const result = db
      .prepare(
        'UPDATE Tasks SET title = ?, description = ?, status = ? WHERE id = ? AND user_id = ?'
      )
      .run(cleanedTitle, cleanedDescription, status, taskId, userId);

    // If no row was updated, the task doesn't exist or belongs to another user
    if (result.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    // Fetch and return the updated task
    const updatedTask = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ? AND user_id = ?'
      )
      .get(taskId, userId);

    return res.status(200).json({
      message: 'Task updated successfully.',
      task: updatedTask,
    });
  } catch (err) {
    console.error('Error updating task:', err);
    return res.status(500).json({
      message: 'Internal server error while updating task.',
    });
  }
});

// Delete one task belonging to the currently logged-in user
app.delete('/api/tasks/:id', (req, res) => {
  try {
    // Check if the user is logged in
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        message: 'Not logged in. Please log in to delete a task.',
      });
    }

    const userId = req.session.userId;
    const rawId = req.params.id;

    // Validate that the task ID from the URL is a positive integer
    if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(Number(rawId)) || Number(rawId) <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.',
      });
    }

    const taskId = Number(rawId);

    // Delete the task only if both the task ID and logged-in user ID match
    const result = db
      .prepare('DELETE FROM Tasks WHERE id = ? AND user_id = ?')
      .run(taskId, userId);

    // If no row was deleted, the task doesn't exist or belongs to another user
    if (result.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    return res.status(200).json({
      message: 'Task deleted successfully.',
    });
  } catch (err) {
    console.error('Error deleting task:', err);
    return res.status(500).json({
      message: 'Internal server error while deleting task.',
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
