import {
  clearSession,
  createClient,
  createQuote,
  deleteClient,
  deleteQuote,
  fetchClients,
  fetchQuoteById,
  fetchQuotes,
  getStoredUser,
  getToken,
} from './api.js';
import { initAuthUI } from './auth-ui.js';

const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const userDisplay = document.getElementById('user-display');
const userDropdown = document.getElementById('user-dropdown');
const menuProfileBtn = document.getElementById('menu-profile-btn');
const logoutBtn = document.getElementById('logout-btn');

const navButtons = document.querySelectorAll('.top-nav-btn');
const sectionQuotes = document.getElementById('section-quotes');
const sectionClients = document.getElementById('section-clients');
const sectionProfile = document.getElementById('section-profile');

// Perfil de empresa
const profileForm = document.getElementById('profile-form');
const profileLogoInput = document.getElementById('profile-logo-input');
const profileLogoPreview = document.getElementById('profile-logo-preview');
const removeLogoBtn = document.getElementById('remove-logo-btn');
const profileFeedback = document.getElementById('profile-feedback');
const backToQuotesBtn = document.getElementById('back-to-quotes-btn');

// Clientes
const clientForm = document.getElementById('client-form');
const clientFeedback = document.getElementById('client-feedback');
const clientsCount = document.getElementById('clients-count');
const clientsList = document.getElementById('clients-list');
const quoteClientSelect = document.getElementById('quote-client');

// Presupuestos
const quoteForm = document.getElementById('quote-form');
const quoteFeedback = document.getElementById('quote-feedback');
const quotesCount = document.getElementById('quotes-count');
const quotesList = document.getElementById('quotes-list');
const itemsContainer = document.getElementById('quote-items-container');
const addItemBtn = document.getElementById('add-item-btn');
const discountTypeSelect = document.getElementById('quote-discount-type');
const discountValueInput = document.getElementById('quote-discount-value');
const calcSubtotal = document.getElementById('calc-subtotal');
const calcDiscount = document.getElementById('calc-discount');
const calcTotal = document.getElementById('calc-total');

// Detalle e impresión
const detailDialog = document.getElementById('quote-detail-dialog');
const detailContent = document.getElementById('quote-detail-content');
const printQuoteBtn = document.getElementById('print-quote-btn');
const closeDetailBtn = document.getElementById('close-detail-btn');

let currentUser = null;
let loadedClients = [];
let draftLogoDataUrl = null;

function getProfileStorageKey(user) {
  const idPart = user?.id ?? user?.email ?? 'default';
  return `presupuestario_company_profile_${idPart}`;
}

function loadCompanyProfile(user = currentUser) {
  const fallbackName = user?.business_name || '';
  const fallbackEmail = user?.email || '';
  const fallbackPhone = user?.phone || '';
  const fallbackNotes = user?.default_notes || '';

  try {
    const raw = localStorage.getItem(getProfileStorageKey(user));
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      business_name: parsed.business_name ?? fallbackName,
      email: parsed.email ?? fallbackEmail,
      phone: parsed.phone ?? fallbackPhone,
      location: parsed.location ?? '',
      website: parsed.website ?? '',
      default_notes: parsed.default_notes ?? fallbackNotes,
      logo_data_url: parsed.logo_data_url ?? null,
    };
  } catch {
    return {
      business_name: fallbackName,
      email: fallbackEmail,
      phone: fallbackPhone,
      location: '',
      website: '',
      default_notes: fallbackNotes,
      logo_data_url: null,
    };
  }
}

function saveCompanyProfileToStorage(profile, user = currentUser) {
  localStorage.setItem(getProfileStorageKey(user), JSON.stringify(profile));
}

function renderLogoPreview(dataUrl) {
  if (dataUrl) {
    profileLogoPreview.innerHTML = `<img src="${dataUrl}" alt="Logo de la empresa" class="logo-preview-img" />`;
    removeLogoBtn.classList.remove('is-hidden');
  } else {
    profileLogoPreview.innerHTML = '<span class="muted">Sin logo cargado</span>';
    removeLogoBtn.classList.add('is-hidden');
  }
}

function populateProfileForm(user = currentUser) {
  const profile = loadCompanyProfile(user);
  draftLogoDataUrl = profile.logo_data_url || null;

  profileForm.business_name.value = profile.business_name || '';
  profileForm.email.value = profile.email || '';
  profileForm.phone.value = profile.phone || '';
  profileForm.location.value = profile.location || '';
  if (profileForm.website) {
    profileForm.website.value = profile.website || '';
  }
  profileForm.default_notes.value = profile.default_notes || '';
  profileLogoInput.value = '';
  renderLogoPreview(draftLogoDataUrl);
}

function setActiveSection(target) {
  navButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.section === target));
  sectionQuotes.classList.toggle('is-hidden', target !== 'quotes');
  sectionClients.classList.toggle('is-hidden', target !== 'clients');
  sectionProfile.classList.toggle('is-hidden', target !== 'profile');
}

function closeUserDropdown() {
  userDropdown.classList.add('is-hidden');
  userDisplay.setAttribute('aria-expanded', 'false');
}

function toggleUserDropdown() {
  const isOpen = !userDropdown.classList.contains('is-hidden');
  if (isOpen) {
    closeUserDropdown();
  } else {
    userDropdown.classList.remove('is-hidden');
    userDisplay.setAttribute('aria-expanded', 'true');
  }
}

function formatMoney(num) {
  return `$${Number(num || 0).toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setFeedback(el, message, type = '') {
  el.textContent = message;
  el.classList.remove('is-error', 'is-ok');
  if (type) el.classList.add(type);
}

function showAuth() {
  currentUser = null;
  closeUserDropdown();
  appView.classList.add('is-hidden');
  authView.classList.remove('is-hidden');
}

function createItemRow(description = '', quantity = 1, unitPrice = 0) {
  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <input type="text" class="item-desc" placeholder="Descripción del ítem" value="${escapeHtml(description)}" required />
    <input type="number" class="item-qty" step="0.01" min="0.01" placeholder="Cant." required />
    <input type="number" class="item-price" step="0.01" min="0" placeholder="Precio unit." required />
    <button type="button" class="danger-link-btn remove-item-btn" title="Quitar ítem">Quitar</button>
  `;

  row.querySelector('.remove-item-btn').addEventListener('click', () => {
    if (itemsContainer.children.length > 1) {
      row.remove();
      recalculateTotals();
    } else {
      setFeedback(quoteFeedback, 'Debe quedar al menos un ítem.', 'is-error');
    }
  });

  row.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', recalculateTotals);
  });

  itemsContainer.appendChild(row);
  recalculateTotals();
}

function resetItems() {
  itemsContainer.innerHTML = '';
  createItemRow('', 1, 0);
}

function getFormItems() {
  const rows = [...itemsContainer.querySelectorAll('.item-row')];
  return rows.map((row, idx) => ({
    description: row.querySelector('.item-desc').value.trim(),
    quantity: Number(row.querySelector('.item-qty').value),
    unit_price: Number(row.querySelector('.item-price').value),
    position: idx,
  }));
}

function recalculateTotals() {
  const items = getFormItems();
  const subtotal = items.reduce((acc, it) => {
    const q = Number.isNaN(it.quantity) ? 0 : Math.max(0, it.quantity);
    const p = Number.isNaN(it.unit_price) ? 0 : Math.max(0, it.unit_price);
    return acc + q * p;
  }, 0);

  const discType = discountTypeSelect.value;
  const discVal = Math.max(0, Number(discountValueInput.value) || 0);
  const discount = discType === 'percent' ? subtotal * (discVal / 100) : discVal;
  const total = Math.max(0, subtotal - discount);

  calcSubtotal.textContent = formatMoney(subtotal);
  calcDiscount.textContent = formatMoney(discount);
  calcTotal.textContent = formatMoney(total);
}

function renderClientSelect(clients) {
  loadedClients = clients;
  const prev = quoteClientSelect.value;
  quoteClientSelect.innerHTML = '<option value="">Sin cliente asignado</option>';
  clients.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    const detail = [c.company, c.email].filter(Boolean).join(' · ');
    opt.textContent = detail ? `${c.name} (${detail})` : c.name;
    quoteClientSelect.appendChild(opt);
  });
  if (prev) quoteClientSelect.value = prev;
}

function renderClients(clients) {
  clientsCount.textContent = `${clients.length} ${clients.length === 1 ? 'cliente' : 'clientes'}`;
  clientsList.innerHTML = '';

  if (clients.length === 0) {
    clientsList.innerHTML = '<p class="muted">Aún no cargaste clientes.</p>';
    return;
  }

  clients.forEach((c) => {
    const row = document.createElement('div');
    row.className = 'ledger-row';
    const meta = [c.company, c.email, c.phone].filter(Boolean).join(' · ') || 'Sin datos adicionales';
    row.innerHTML = `
      <div class="ledger-main">
        <span class="ledger-title">${escapeHtml(c.name)}</span>
        <span class="ledger-sub">${escapeHtml(meta)}</span>
      </div>
      <div class="ledger-actions">
        <button type="button" class="danger-link-btn" data-delete-client="${c.id}">Eliminar</button>
      </div>
    `;
    row.querySelector('[data-delete-client]').addEventListener('click', async () => {
      try {
        await deleteClient(c.id);
        await loadClients();
      } catch (err) {
        setFeedback(clientFeedback, err.message, 'is-error');
      }
    });
    clientsList.appendChild(row);
  });
}

function buildPrintableQuoteHtml(data, profile) {
  const quote = data.quote || {};
  const items = data.items || [];
  const summary = data.summary || {};

  const companyName =
    (profile?.business_name || '').trim() || currentUser?.name || 'Presupuestario';

  const senderLines = [
    profile?.email ? `Email: ${escapeHtml(profile.email)}` : null,
    profile?.phone ? `Tel: ${escapeHtml(profile.phone)}` : null,
    profile?.location ? `Ubicación: ${escapeHtml(profile.location)}` : null,
    profile?.website ? `Web: ${escapeHtml(profile.website)}` : null,
  ]
    .filter(Boolean)
    .join('<br>');

  const matchedClient = loadedClients.find((c) => String(c.id) === String(quote.client_id));
  const clientName = quote.client_name || matchedClient?.name || 'Sin cliente asignado';
  const clientCompany = quote.client_company || matchedClient?.company || '';
  const clientEmail = quote.client_email || matchedClient?.email || '';
  const clientPhone = quote.client_phone || matchedClient?.phone || '';

  const receiverLines = [
    clientCompany ? `Empresa / Proyecto: ${escapeHtml(clientCompany)}` : null,
    clientEmail ? `Email: ${escapeHtml(clientEmail)}` : null,
    clientPhone ? `Tel: ${escapeHtml(clientPhone)}` : null,
  ]
    .filter(Boolean)
    .join('<br>');

  const logoHtml = profile?.logo_data_url
    ? `<img src="${profile.logo_data_url}" alt="Logo de ${escapeHtml(companyName)}" class="quote-doc-logo" />`
    : '';

  const itemsRowsHtml = items
    .map((it) => {
      const qty = Number(it.quantity || 0);
      const price = Number(it.unit_price || 0);
      const lineTotal = qty * price;
      return `
        <tr>
          <td>${escapeHtml(it.description)}</td>
          <td class="num-col">${qty}</td>
          <td class="num-col">${formatMoney(price)}</td>
          <td class="num-col">${formatMoney(lineTotal)}</td>
        </tr>
      `;
    })
    .join('');

  const validUntilText = quote.valid_until
    ? ` · Válido hasta: ${escapeHtml(String(quote.valid_until).slice(0, 10))}`
    : '';

  return `
    <div class="quote-doc-header">
      ${logoHtml}
      <div>
        <div class="quote-doc-company-name">${escapeHtml(companyName)}</div>
        <div class="muted">${escapeHtml(quote.quote_number || '')} · Estado: ${escapeHtml(quote.status || 'draft')}${validUntilText}</div>
      </div>
    </div>

    <div class="quote-parties-grid">
      <div>
        <div class="quote-party-label">Emisor</div>
        <div class="quote-party-title">${escapeHtml(companyName)}</div>
        ${senderLines ? `<div class="muted">${senderLines}</div>` : '<div class="muted">Sin datos adicionales</div>'}
      </div>

      <div>
        <div class="quote-party-label">Cliente</div>
        <div class="quote-party-title">${escapeHtml(clientName)}</div>
        ${receiverLines ? `<div class="muted">${receiverLines}</div>` : '<div class="muted">Sin datos adicionales</div>'}
      </div>
    </div>

    <h2>${escapeHtml(quote.title || '')}</h2>

    <table class="quote-items-table">
      <thead>
        <tr>
          <th>Descripción</th>
          <th class="num-col">Cant.</th>
          <th class="num-col">Unitario</th>
          <th class="num-col">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRowsHtml}
      </tbody>
    </table>

    <p>Subtotal: <strong>${formatMoney(summary.subtotal)}</strong></p>
    <p>Descuento: <strong>${formatMoney(summary.discount)}</strong></p>
    <p>Total: <strong>${formatMoney(summary.total)}</strong></p>
    ${quote.notes ? `<p class="muted" style="margin-top:12px;">Notas: ${escapeHtml(quote.notes)}</p>` : ''}
  `;
}

async function openQuoteDetail(quoteId, triggerPrint = false) {
  try {
    const data = await fetchQuoteById(quoteId);
    const profile = loadCompanyProfile(currentUser);
    detailContent.innerHTML = buildPrintableQuoteHtml(data, profile);
    detailDialog.showModal();
    if (triggerPrint) {
      requestAnimationFrame(() => {
        window.print();
      });
    }
  } catch (err) {
    setFeedback(quoteFeedback, err.message, 'is-error');
  }
}

function renderQuotes(quotes) {
  quotesCount.textContent = `${quotes.length} ${quotes.length === 1 ? 'presupuesto' : 'presupuestos'}`;
  quotesList.innerHTML = '';

  if (quotes.length === 0) {
    quotesList.innerHTML = '<p class="muted">Aún no cargaste presupuestos.</p>';
    return;
  }

  quotes.forEach((q) => {
    const row = document.createElement('div');
    row.className = 'ledger-row';
    const sub = [
      q.quote_number,
      q.client_name || 'Sin cliente',
      q.valid_until ? `Vence: ${String(q.valid_until).slice(0, 10)}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    row.innerHTML = `
      <div class="ledger-main">
        <span class="ledger-title">${escapeHtml(q.title)}</span>
        <span class="ledger-sub">${escapeHtml(sub)}</span>
      </div>
      <div class="ledger-actions">
        <span class="status-tag">${escapeHtml(q.status || 'draft')}</span>
        <button type="button" class="ghost-btn" data-view-quote="${q.id}">Ver</button>
        <button type="button" class="ghost-btn" data-print-quote="${q.id}">Imprimir</button>
        <button type="button" class="danger-link-btn" data-delete-quote="${q.id}">Eliminar</button>
      </div>
    `;

    row.querySelector('[data-view-quote]').addEventListener('click', () => {
      openQuoteDetail(q.id, false);
    });

    row.querySelector('[data-print-quote]').addEventListener('click', () => {
      openQuoteDetail(q.id, true);
    });

    row.querySelector('[data-delete-quote]').addEventListener('click', async () => {
      try {
        await deleteQuote(q.id);
        await loadQuotes();
      } catch (err) {
        setFeedback(quoteFeedback, err.message, 'is-error');
      }
    });

    quotesList.appendChild(row);
  });
}

async function loadClients() {
  const data = await fetchClients();
  const list = data.clients || [];
  renderClients(list);
  renderClientSelect(list);
}

async function loadQuotes() {
  const data = await fetchQuotes();
  renderQuotes(data.quotes || []);
}

async function loadWorkspace() {
  await Promise.all([loadClients(), loadQuotes()]);
}

function showApp(user) {
  currentUser = user;
  authView.classList.add('is-hidden');
  appView.classList.remove('is-hidden');
  userDisplay.textContent = user?.name ? `${user.name}` : user?.email || '';

  const profile = loadCompanyProfile(user);
  if (!quoteForm.notes.value && (profile.default_notes || user?.default_notes)) {
    quoteForm.notes.value = profile.default_notes || user.default_notes;
  }

  populateProfileForm(user);
  loadWorkspace().catch((err) => {
    setFeedback(quoteFeedback, err.message, 'is-error');
  });
}

// Menú desplegable en nombre de usuario -> Perfil
userDisplay.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleUserDropdown();
});

menuProfileBtn.addEventListener('click', () => {
  closeUserDropdown();
  setFeedback(profileFeedback, '');
  populateProfileForm(currentUser);
  setActiveSection('profile');
});

backToQuotesBtn.addEventListener('click', () => {
  setActiveSection('quotes');
});

document.addEventListener('click', (e) => {
  if (!userDropdown.classList.contains('is-hidden') && !e.target.closest('.user-menu-wrap')) {
    closeUserDropdown();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !userDropdown.classList.contains('is-hidden')) {
    closeUserDropdown();
  }
});

profileLogoInput.addEventListener('change', () => {
  const file = profileLogoInput.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    setFeedback(profileFeedback, 'Seleccioná un archivo de imagen válido.', 'is-error');
    profileLogoInput.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    draftLogoDataUrl = typeof reader.result === 'string' ? reader.result : null;
    renderLogoPreview(draftLogoDataUrl);
    setFeedback(profileFeedback, '');
  };
  reader.readAsDataURL(file);
});

removeLogoBtn.addEventListener('click', () => {
  draftLogoDataUrl = null;
  profileLogoInput.value = '';
  renderLogoPreview(null);
});

profileForm.addEventListener('submit', (e) => {
  e.preventDefault();
  setFeedback(profileFeedback, '');

  const fd = new FormData(profileForm);
  const updatedProfile = {
    business_name: String(fd.get('business_name') || '').trim(),
    email: String(fd.get('email') || '').trim(),
    phone: String(fd.get('phone') || '').trim(),
    location: String(fd.get('location') || '').trim(),
    website: String(fd.get('website') || '').trim(),
    default_notes: String(fd.get('default_notes') || '').trim(),
    logo_data_url: draftLogoDataUrl,
  };

  try {
    saveCompanyProfileToStorage(updatedProfile, currentUser);
    if (updatedProfile.default_notes && !quoteForm.notes.value.trim()) {
      quoteForm.notes.value = updatedProfile.default_notes;
    }
    setFeedback(profileFeedback, 'Perfil guardado.', 'is-ok');
  } catch {
    setFeedback(
      profileFeedback,
      'No se pudo guardar en el navegador (el logo puede ser muy pesado). Probá con una imagen más liviana.',
      'is-error'
    );
  }
});

clientForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setFeedback(clientFeedback, '');

  const fd = new FormData(clientForm);
  const email = String(fd.get('email') || '').trim();

  if (!email) {
    setFeedback(clientFeedback, 'El email del cliente es obligatorio.', 'is-error');
    return;
  }

  const payload = {
    name: String(fd.get('name') || '').trim(),
    company: String(fd.get('company') || '').trim() || null,
    email,
    phone: String(fd.get('phone') || '').trim() || null,
  };

  try {
    await createClient(payload);
    clientForm.reset();
    setFeedback(clientFeedback, 'Cliente guardado.', 'is-ok');
    await loadClients();
  } catch (err) {
    setFeedback(clientFeedback, err.message, 'is-error');
  }
});

quoteForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setFeedback(quoteFeedback, '');

  const fd = new FormData(quoteForm);
  const rawClientId = String(fd.get('client_id') || '').trim();
  const rawValidUntil = String(fd.get('valid_until') || '').trim();
  const status = String(fd.get('status') || 'draft');
  const selectedClient = loadedClients.find((c) => String(c.id) === rawClientId);

  if (status !== 'draft') {
    if (!selectedClient) {
      setFeedback(
        quoteFeedback,
        'Seleccioná un cliente con email antes de enviar el presupuesto.',
        'is-error'
      );
      return;
    }
    if (!selectedClient.email || !String(selectedClient.email).trim()) {
      setFeedback(
        quoteFeedback,
        'El cliente seleccionado no tiene un email registrado para enviar el presupuesto.',
        'is-error'
      );
      return;
    }
  }

  const payload = {
    title: String(fd.get('title') || '').trim(),
    client_id: rawClientId ? Number(rawClientId) : null,
    quote_number: String(fd.get('quote_number') || '').trim() || undefined,
    status,
    discount_type: String(fd.get('discount_type') || 'amount'),
    discount_value: Number(fd.get('discount_value') || 0),
    valid_until: rawValidUntil || null,
    notes: String(fd.get('notes') || '').trim() || null,
    items: getFormItems(),
  };

  try {
    await createQuote(payload);
    quoteForm.reset();
    const profile = loadCompanyProfile(currentUser);
    const defaultNotes = profile.default_notes || currentUser?.default_notes;
    if (defaultNotes) {
      quoteForm.notes.value = defaultNotes;
    }
    resetItems();
    setFeedback(quoteFeedback, 'Presupuesto guardado.', 'is-ok');
    await loadQuotes();
  } catch (err) {
    setFeedback(quoteFeedback, err.message, 'is-error');
  }
});

addItemBtn.addEventListener('click', () => createItemRow('', 1, 0));
discountTypeSelect.addEventListener('change', recalculateTotals);
discountValueInput.addEventListener('input', recalculateTotals);
printQuoteBtn.addEventListener('click', () => window.print());
closeDetailBtn.addEventListener('click', () => detailDialog.close());

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setActiveSection(btn.dataset.section);
  });
});

logoutBtn.addEventListener('click', () => {
  clearSession();
  showAuth();
});

window.addEventListener('auth:unauthorized', () => {
  showAuth();
});

resetItems();

initAuthUI({
  onAuthenticated: (user) => showApp(user),
});

if (getToken()) {
  showApp(getStoredUser());
} else {
  showAuth();
}
const openContactBtn = document.getElementById('open-contact-btn');
const closeContactBtn = document.getElementById('close-contact-btn');
const contactModal = document.getElementById('contact-modal');
const contactForm = document.getElementById('contact-form');
const contactStatus = document.getElementById('contact-status');
const sendContactBtn = document.getElementById('send-contact-btn');

openContactBtn?.addEventListener('click', () => {
  contactStatus.textContent = '';
  contactStatus.className = 'feedback-line';
  contactModal?.showModal();
});

closeContactBtn?.addEventListener('click', () => {
  contactModal?.close();
});

contactForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  sendContactBtn.disabled = true;
  contactStatus.textContent = 'Enviando...';
  contactStatus.className = 'feedback-line';

  const formData = new FormData(contactForm);
  const payload = {
    name: String(formData.get('name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    message: String(formData.get('message') || '').trim(),
  };

  try {
    const res = await fetch('https://marpresupuestario-api.onrender.com/api/contacto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) throw new Error('Error al enviar');

    contactForm.reset();
    contactStatus.textContent = 'Mensaje enviado. ¡Gracias por escribirnos!';
    contactStatus.className = 'feedback-line is-ok';
  } catch {
    contactStatus.textContent = 'No se pudo enviar el mensaje. Intentá más tarde.';
    contactStatus.className = 'feedback-line is-error';
  } finally {
    sendContactBtn.disabled = false;
  }
});