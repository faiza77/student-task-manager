// Base URL of the Express backend server
const API_BASE_URL = 'http://127.0.0.1:3000'; 

// Valid status values expected by the backend API
const STATUS_OPTIONS = ['Pending', 'In Progress', 'Completed'];

// Get elements from dashboard.html using their exact IDs
const userNameEl = document.getElementById('user-name');
const logoutBtn = document.getElementById('logout-btn');
const dashboardMessage = document.getElementById('dashboard-message');

const totalCountEl = document.getElementById('total-count');
const pendingCountEl = document.getElementById('pending-count');
const inProgressCountEl = document.getElementById('in-progress-count');
const completedCountEl = document.getElementById('completed-count');

const taskForm = document.getElementById('task-form');
const taskTitleInput = document.getElementById('task-title');
const taskDescriptionInput = document.getElementById('task-description');
const taskSubmitBtn = document.getElementById('task-submit-btn');

const searchInput = document.getElementById('search-input');
const statusFilter = document.getElementById('status-filter');
const taskListEl = document.getElementById('task-list');

// Store the fetched tasks and track which task is currently being edited
let allTasks = [];
let editingTaskId = null;

// Show a success or error message inside #dashboard-message
function showMessage(message, type) {
  dashboardMessage.textContent = message;
  dashboardMessage.className = 'message-box';

  if (type === 'success') {
    dashboardMessage.classList.add('message-success');
  } else {
    dashboardMessage.classList.add('message-error');
  }
}

// Hide and clear the dashboard message box
function clearMessage() {
  dashboardMessage.textContent = '';
  dashboardMessage.className = 'message-box hidden';
}

// Format a SQLite timestamp (UTC) into a readable date string
function formatCreatedDate(dateValue) {
  if (!dateValue) {
    return 'Created date unavailable';
  }

  // SQLite CURRENT_TIMESTAMP looks like "2026-12-18 19:20:00" (UTC)
  const normalized = String(dateValue).includes('T')
    ? String(dateValue)
    : String(dateValue).replace(' ', 'T') + 'Z';
  const parsedDate = new Date(normalized);

  if (Number.isNaN(parsedDate.getTime())) {
    return `Created: ${dateValue}`;
  }

  return `Created: ${parsedDate.toLocaleString()}`;
}

// Map each task status to its matching CSS classes in style.css
function getStatusClasses(status) {
  if (status === 'In Progress') {
    return { itemClass: 'status-in-progress', badgeClass: 'badge-in-progress' };
  }
  if (status === 'Completed') {
    return { itemClass: 'status-completed', badgeClass: 'badge-completed' };
  }
  return { itemClass: 'status-pending', badgeClass: 'badge-pending' };
}

// Check if the user is logged in (GET /api/me)
async function checkLoginSession() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/me`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401 || !response.ok) {
      window.location.href = 'index.html';
      return false;
    }

    const data = await response.json().catch(() => ({}));

    if (!data.user || !data.user.name) {
      window.location.href = 'index.html';
      return false;
    }

    userNameEl.textContent = data.user.name;
    return true;
  } catch (error) {
    console.error('Error checking login session:', error);
    showMessage(
      'Unable to verify your session. Please make sure the backend is running.',
      'error'
    );
    return false;
  }
}

// Update the four summary cards based on all tasks owned by the user
function updateSummaryCounts() {
  const total = allTasks.length;
  let pending = 0;
  let inProgress = 0;
  let completed = 0;

  for (const task of allTasks) {
    if (task.status === 'Pending') {
      pending += 1;
    } else if (task.status === 'In Progress') {
      inProgress += 1;
    } else if (task.status === 'Completed') {
      completed += 1;
    }
  }

  totalCountEl.textContent = total;
  pendingCountEl.textContent = pending;
  inProgressCountEl.textContent = inProgress;
  completedCountEl.textContent = completed;
}

// Filter tasks by both search text and selected status
function getFilteredTasks() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;

  return allTasks.filter((task) => {
    const matchesStatus =
      selectedStatus === 'All' || task.status === selectedStatus;

    const titleText = (task.title || '').toLowerCase();
    const descriptionText = (task.description || '').toLowerCase();
    const matchesSearch =
      !searchTerm ||
      titleText.includes(searchTerm) ||
      descriptionText.includes(searchTerm);

    return matchesStatus && matchesSearch;
  });
}

// Build an inline edit form for a task item using safe DOM methods
function createEditFormElement(task) {
  const { itemClass } = getStatusClasses(task.status);
  const article = document.createElement('article');
  article.className = `task-item ${itemClass}`;

  const form = document.createElement('form');
  form.className = 'task-form';
  form.style.width = '100%';

  // Title input
  const titleGroup = document.createElement('div');
  titleGroup.className = 'form-group';
  const titleLabel = document.createElement('label');
  titleLabel.textContent = 'Title';
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.value = task.title || '';
  titleInput.required = true;
  titleGroup.appendChild(titleLabel);
  titleGroup.appendChild(titleInput);

  // Description textarea
  const descGroup = document.createElement('div');
  descGroup.className = 'form-group';
  const descLabel = document.createElement('label');
  descLabel.textContent = 'Description';
  const descInput = document.createElement('textarea');
  descInput.rows = 2;
  descInput.value = task.description || '';
  descGroup.appendChild(descLabel);
  descGroup.appendChild(descInput);

  // Status select dropdown
  const statusGroup = document.createElement('div');
  statusGroup.className = 'form-group';
  const statusLabel = document.createElement('label');
  statusLabel.textContent = 'Status';
  const statusSelect = document.createElement('select');

  for (const optionValue of STATUS_OPTIONS) {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = optionValue;
    if (optionValue === task.status) {
      option.selected = true;
    }
    statusSelect.appendChild(option);
  }
  statusGroup.appendChild(statusLabel);
  statusGroup.appendChild(statusSelect);

  // Action buttons (Save and Cancel)
  const actions = document.createElement('div');
  actions.className = 'form-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-small btn-outline';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => {
    editingTaskId = null;
    renderTasks();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'btn btn-small btn-primary';
  saveBtn.textContent = 'Save Changes';

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);

  // Submit updated task fields to PUT /api/tasks/:id
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const updatedTitle = titleInput.value.trim();
    const updatedDescription = descInput.value.trim();
    const updatedStatus = statusSelect.value;

    if (!updatedTitle) {
      showMessage('Task title cannot be empty.', 'error');
      return;
    }

    saveBtn.disabled = true;
    await updateTask(task.id, updatedTitle, updatedDescription, updatedStatus);
    saveBtn.disabled = false;
  });

  form.appendChild(titleGroup);
  form.appendChild(descGroup);
  form.appendChild(statusGroup);
  form.appendChild(actions);

  article.appendChild(form);
  return article;
}

// Build a single task display card using safe DOM methods (textContent)
function createTaskElement(task) {
  if (editingTaskId === task.id) {
    return createEditFormElement(task);
  }

  const { itemClass, badgeClass } = getStatusClasses(task.status);

  const article = document.createElement('article');
  article.className = `task-item ${itemClass}`;

  // Task content area
  const content = document.createElement('div');
  content.className = 'task-content';

  const topRow = document.createElement('div');
  topRow.className = 'task-top';

  const titleEl = document.createElement('h3');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const badgeEl = document.createElement('span');
  badgeEl.className = `status-badge ${badgeClass}`;
  badgeEl.textContent = task.status;

  topRow.appendChild(titleEl);
  topRow.appendChild(badgeEl);
  content.appendChild(topRow);

  const descriptionEl = document.createElement('p');
  descriptionEl.className = 'task-description';
  descriptionEl.textContent = task.description || 'No description provided.';
  content.appendChild(descriptionEl);

  const dateEl = document.createElement('p');
  dateEl.className = 'task-date';
  dateEl.textContent = formatCreatedDate(task.created_at);
  content.appendChild(dateEl);

  // Task action buttons (Edit and Delete)
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-small btn-edit';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => {
    editingTaskId = task.id;
    renderTasks();
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-small btn-delete';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => {
    deleteTask(task.id, task.title);
  });

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  article.appendChild(content);
  article.appendChild(actions);

  return article;
}

// Render the filtered tasks inside #task-list
function renderTasks() {
  const filteredTasks = getFilteredTasks();
  taskListEl.replaceChildren();

  if (filteredTasks.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.id = 'empty-state';
    emptyState.className = 'empty-state';
    emptyState.textContent =
      allTasks.length === 0
        ? 'No tasks yet. Add your first task above to get started.'
        : 'No tasks match your current search or filter.';
    taskListEl.appendChild(emptyState);
    return;
  }

  for (const task of filteredTasks) {
    taskListEl.appendChild(createTaskElement(task));
  }
}

// Load all tasks for the logged-in user (GET /api/tasks)
async function loadTasks() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      showMessage(
        (data && data.message) || 'Failed to load tasks. Please try again.',
        'error'
      );
      return;
    }

    allTasks = Array.isArray(data) ? data : [];
    updateSummaryCounts();
    renderTasks();
  } catch (error) {
    console.error('Error loading tasks:', error);
    showMessage(
      'Unable to load tasks. Please make sure the backend is running.',
      'error'
    );
  }
}

// Add a new task (POST /api/tasks)
async function handleAddTask(event) {
  event.preventDefault();
  clearMessage();

  const title = taskTitleInput.value.trim();
  const description = taskDescriptionInput.value.trim();

  if (!title) {
    showMessage('Task title is required and cannot be empty.', 'error');
    return;
  }

  taskSubmitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ title, description }),
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Failed to add task.', 'error');
      return;
    }

    taskForm.reset();
    showMessage(data.message || 'Task created successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error adding task:', error);
    showMessage(
      'Unable to add task. Please make sure the backend is running.',
      'error'
    );
  } finally {
    taskSubmitBtn.disabled = false;
  }
}

// Update an existing task (PUT /api/tasks/:id)
async function updateTask(taskId, title, description, status) {
  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ title, description, status }),
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Failed to update task.', 'error');
      return;
    }

    editingTaskId = null;
    showMessage(data.message || 'Task updated successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error updating task:', error);
    showMessage(
      'Unable to update task. Please make sure the backend is running.',
      'error'
    );
  }
}

// Delete a task after user confirmation (DELETE /api/tasks/:id)
async function deleteTask(taskId, taskTitle) {
  const confirmed = window.confirm(
    `Are you sure you want to delete "${taskTitle}"?`
  );
  if (!confirmed) {
    return;
  }

  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
      method: 'DELETE',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Failed to delete task.', 'error');
      return;
    }

    if (editingTaskId === taskId) {
      editingTaskId = null;
    }

    showMessage(data.message || 'Task deleted successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error deleting task:', error);
    showMessage(
      'Unable to delete task. Please make sure the backend is running.',
      'error'
    );
  }
}

// Log out the current user (POST /api/logout)
async function handleLogout() {
  clearMessage();
  logoutBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/logout`, {
      method: 'POST',
      credentials: 'include',
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Logout failed. Please try again.', 'error');
      return;
    }

    window.location.href = 'index.html';
  } catch (error) {
    console.error('Error logging out:', error);
    showMessage(
      'Unable to log out. Please make sure the backend is running.',
      'error'
    );
  } finally {
    logoutBtn.disabled = false;
  }
}

// Event listeners
taskForm.addEventListener('submit', handleAddTask);
searchInput.addEventListener('input', renderTasks);
statusFilter.addEventListener('change', renderTasks);
logoutBtn.addEventListener('click', handleLogout);

// Check authentication first, then load the user's tasks
async function initDashboard() {
  const isLoggedIn = await checkLoginSession();
  if (isLoggedIn) {
    await loadTasks();
  }
}

initDashboard();
