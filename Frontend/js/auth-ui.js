import { loginUser, registerUser, saveSession } from './api.js';

export function initAuthUI({ onAuthenticated }) {
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authTitle = document.getElementById('auth-title');
  const authSubtitle = document.getElementById('auth-subtitle');
  const loginError = document.getElementById('login-error');
  const registerError = document.getElementById('register-error');
  const loginSubmit = document.getElementById('login-submit');
  const registerSubmit = document.getElementById('register-submit');

  function setMode(mode) {
    const isLogin = mode === 'login';

    tabLogin.classList.toggle('is-active', isLogin);
    tabLogin.setAttribute('aria-selected', String(isLogin));

    tabRegister.classList.toggle('is-active', !isLogin);
    tabRegister.setAttribute('aria-selected', String(!isLogin));

    loginForm.classList.toggle('is-hidden', !isLogin);
    registerForm.classList.toggle('is-hidden', isLogin);

    authTitle.textContent = isLogin ? 'Iniciar sesión' : 'Crear cuenta';
    authSubtitle.textContent = isLogin
      ? 'Accedé a tus clientes y presupuestos.'
      : 'Creá tu cuenta para guardar tus clientes y presupuestos.';

    loginError.textContent = '';
    registerError.textContent = '';
  }

  tabLogin.addEventListener('click', () => setMode('login'));
  tabRegister.addEventListener('click', () => setMode('register'));

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.textContent = '';
    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Ingresando...';

    const formData = new FormData(loginForm);
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '');

    try {
      const { token, user } = await loginUser({ email, password });
      saveSession(token, user);
      loginForm.reset();
      onAuthenticated(user);
    } catch (err) {
      loginError.textContent = err.message || 'No se pudo iniciar sesión';
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = 'Iniciar sesión';
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    registerError.textContent = '';
    registerSubmit.disabled = true;
    registerSubmit.textContent = 'Creando cuenta...';

    const formData = new FormData(registerForm);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      business_name: String(formData.get('business_name') || '').trim() || null,
      email: String(formData.get('email') || '').trim(),
      phone: String(formData.get('phone') || '').trim() || null,
      password: String(formData.get('password') || ''),
      default_notes: String(formData.get('default_notes') || '').trim() || null,
    };

    try {
      const { token, user } = await registerUser(payload);
      saveSession(token, user);
      registerForm.reset();
      onAuthenticated(user);
    } catch (err) {
      registerError.textContent = err.message || 'No se pudo registrar la cuenta';
    } finally {
      registerSubmit.disabled = false;
      registerSubmit.textContent = 'Registrarme';
    }
  });
}