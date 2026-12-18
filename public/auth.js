// Base URL of the Express backend server
const API_BASE_URL = 'http://127.0.0.1:3000'; 

// Get elements from index.html using their exact IDs
const showLoginBtn = document.getElementById('show-login-btn');
const showRegisterBtn = document.getElementById('show-register-btn');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const authMessage = document.getElementById('auth-message');

const loginEmailInput = document.getElementById('login-email');
const loginPasswordInput = document.getElementById('login-password');
const loginSubmitBtn = document.getElementById('login-submit-btn');

const registerNameInput = document.getElementById('register-name');
const registerEmailInput = document.getElementById('register-email');
const registerPasswordInput = document.getElementById('register-password');
const registerSubmitBtn = document.getElementById('register-submit-btn');

// Show a success or error message inside #auth-message
function showMessage(message, type) {
  authMessage.textContent = message;
  authMessage.className = 'message-box';

  if (type === 'success') {
    authMessage.classList.add('message-success');
  } else {
    authMessage.classList.add('message-error');
  }
}

// Hide and clear the message box
function clearMessage() {
  authMessage.textContent = '';
  authMessage.className = 'message-box hidden';
}

// Switch UI to the Login form
function showLoginForm(keepMessage = false) {
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');

  showLoginBtn.classList.add('active');
  showLoginBtn.setAttribute('aria-selected', 'true');
  showRegisterBtn.classList.remove('active');
  showRegisterBtn.setAttribute('aria-selected', 'false');

  if (!keepMessage) {
    clearMessage();
  }
}

// Switch UI to the Registration form
function showRegisterForm() {
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');

  showRegisterBtn.classList.add('active');
  showRegisterBtn.setAttribute('aria-selected', 'true');
  showLoginBtn.classList.remove('active');
  showLoginBtn.setAttribute('aria-selected', 'false');

  clearMessage();
}

// Handle user registration (POST /api/register)
async function handleRegister(event) {
  event.preventDefault();
  clearMessage();

  const name = registerNameInput.value.trim();
  const email = registerEmailInput.value.trim();
  const password = registerPasswordInput.value;

  if (!name || !email || !password) {
    showMessage('Please fill in your name, email, and password.', 'error');
    return;
  }

  registerSubmitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Registration failed. Please try again.', 'error');
      return;
    }

    // Clear the registration form and switch to the login form
    registerForm.reset();
    showLoginForm(true);
    showMessage(
      data.message || 'Account created successfully. Please log in.',
      'success'
    );
  } catch (error) {
    console.error('Network error during registration:', error);
    showMessage(
      'Unable to connect to the server. Please make sure the backend is running.',
      'error'
    );
  } finally {
    registerSubmitBtn.disabled = false;
  }
}

// Handle user login (POST /api/login)
async function handleLogin(event) {
  event.preventDefault();
  clearMessage();

  const email = loginEmailInput.value.trim();
  const password = loginPasswordInput.value;

  if (!email || !password) {
    showMessage('Please enter both your email and password.', 'error');
    return;
  }

  loginSubmitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Login failed. Please check your credentials.', 'error');
      return;
    }

    // Redirect to the dashboard after the session cookie is created
    window.location.href = 'dashboard.html';
  } catch (error) {
    console.error('Network error during login:', error);
    showMessage(
      'Unable to connect to the server. Please make sure the backend is running.',
      'error'
    );
  } finally {
    loginSubmitBtn.disabled = false;
  }
}

// Event listeners for tab buttons and forms
showLoginBtn.addEventListener('click', () => showLoginForm());
showRegisterBtn.addEventListener('click', showRegisterForm);
registerForm.addEventListener('submit', handleRegister);
loginForm.addEventListener('submit', handleLogin);
