import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const config = window.PROMZY_CONFIG || {};
const configured = config.SUPABASE_URL && config.SUPABASE_ANON_KEY && !config.SUPABASE_URL.includes('YOUR_') && !config.SUPABASE_ANON_KEY.includes('YOUR_');
const supabase = configured ? createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY) : null;
const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentProfile = null;
let isAdmin = false;
let allProducts = [];
let authMode = 'signup';

$('year').textContent = new Date().getFullYear();

function showToast(message) {
  const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
  window.clearTimeout(showToast.timer); showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 3400);
}
function setMessage(id, message, error = false) {
  const el = $(id); el.textContent = message; el.classList.toggle('error', error);
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function formatPrice(value) {
  return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS', maximumFractionDigits: 2 }).format(Number(value));
}
function formatDate(value) {
  return new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}
function cleanPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = '233' + digits.slice(1);
  if (digits.length === 9) digits = '233' + digits;
  return digits;
}
function whatsappLink(product) {
  const phone = cleanPhone(product.profiles?.whatsapp);
  const message = `Hello, I'm interested in your product: ${product.title}. I saw it on PROMZY MARKET.`;
  return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : '';
}
function setConfiguredNotice() {
  $('notice').classList.remove('hidden');
  $('notice').innerHTML = 'Connect your Supabase project to activate accounts and product listings. Follow the setup guide included with the project files.';
}

function productCard(product) {
  const seller = product.profiles?.username || 'Seller';
  const wa = whatsappLink(product);
  const image = product.image_url || '';
  return `<article class="product-card">
    <div class="product-image-wrap">${image ? `<img class="product-image" src="${escapeHTML(image)}" alt="${escapeHTML(product.title)}" loading="lazy">` : '<div class="image-placeholder">🛍️</div>'}<span class="category-chip">${escapeHTML(product.category)}</span></div>
    <div class="product-info"><div class="product-price">${formatPrice(product.price)}</div><h3>${escapeHTML(product.title)}</h3><p class="product-description">${escapeHTML(product.description || 'Contact the seller for more details.')}</p><div class="seller-meta"><span class="seller-avatar">${escapeHTML(seller.charAt(0).toUpperCase())}</span><span>Posted by <b>@${escapeHTML(seller)}</b></span></div><div class="product-date">Posted ${formatDate(product.created_at)}</div>${wa ? `<a class="whatsapp-button" href="${wa}" target="_blank" rel="noopener noreferrer"><span>◉</span> Order on WhatsApp <span class="wa-arrow">↗</span></a>` : '<span class="whatsapp-button disabled">Seller contact unavailable</span>'}</div>
  </article>`;
}

function renderProducts() {
  const query = $('searchInput').value.trim().toLowerCase();
  const category = $('categoryFilter').value;
  const sort = $('sortFilter').value;
  let filtered = allProducts.filter(p => (!category || p.category === category) && (!query || `${p.title} ${p.description || ''} ${p.category} ${p.profiles?.username || ''}`.toLowerCase().includes(query)));
  if (sort === 'low') filtered.sort((a,b) => Number(a.price) - Number(b.price));
  else if (sort === 'high') filtered.sort((a,b) => Number(b.price) - Number(a.price));
  else filtered.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  $('productGrid').innerHTML = filtered.map(productCard).join('');
  $('emptyState').classList.toggle('hidden', filtered.length !== 0);
  $('productGrid').classList.toggle('hidden', filtered.length === 0);
}

async function loadProducts() {
  if (!supabase) { setConfiguredNotice(); $('productGrid').innerHTML = '<div class="loading-state">Your marketplace is ready for Supabase setup.</div>'; return; }
  $('productGrid').innerHTML = '<div class="loading-state">Loading products <span class="loader"></span></div>';
  const { data, error } = await supabase.from('products').select('id,title,description,price,category,image_url,created_at,seller_id,profiles(username,whatsapp)').eq('status','active').order('created_at',{ascending:false});
  if (error) { $('productGrid').innerHTML = '<div class="loading-state">Could not load products. Check that the SQL setup has been completed.</div>'; console.error(error); return; }
  allProducts = data || []; renderProducts();
}

function openAuth(mode = 'signup') {
  setAuthMode(mode); $('authModal').classList.remove('hidden'); document.body.classList.add('modal-open');
}
function closeAuth() { $('authModal').classList.add('hidden'); document.body.classList.remove('modal-open'); }
function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.auth-tabs button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('signupFields').classList.toggle('hidden', mode === 'login');
  $('authTitle').textContent = mode === 'login' ? 'Welcome back' : 'Join the marketplace';
  $('authSubmitBtn').innerHTML = mode === 'login' ? 'Login <span>→</span>' : 'Create account <span>→</span>';
  $('authForm').elements.username.required = mode === 'signup';
  $('authForm').elements.whatsapp.required = mode === 'signup';
  setMessage('authMessage','');
}

async function loadProfile(user) {
  const { data, error } = await supabase.from('profiles').select('id,username,whatsapp').eq('id', user.id).maybeSingle();
  if (error) console.error('Profile load:', error);
  currentProfile = data;
  const { data: role } = await supabase.from('admin_roles').select('user_id').eq('user_id', user.id).maybeSingle();
  isAdmin = !!role;
  updateAccountUI();
}
function updateAccountUI() {
  $('authOpenBtn').classList.toggle('hidden', !!currentUser);
  $('accountBtn').classList.toggle('hidden', !currentUser);
  $('sellerArea').classList.toggle('hidden', !currentUser);
  $('sellerStartBtn').textContent = currentUser ? 'Open seller dashboard' : 'Start selling';
  if (currentUser) {
    $('sellerUsername').textContent = currentProfile?.username ? '@' + currentProfile.username : currentUser.email;
    $('sellerWhatsapp').textContent = currentProfile?.whatsapp ? 'WhatsApp: ' + currentProfile.whatsapp : 'Add a WhatsApp number to your profile.';
    $('adminPanel').classList.toggle('hidden', !isAdmin);
    loadSellerProducts();
    if (isAdmin) loadAdminProducts();
  }
}
async function loadSellerProducts() {
  if (!currentUser) return;
  const { data, error } = await supabase.from('products').select('id').eq('seller_id', currentUser.id);
  if (!error) $('sellerCount').textContent = (data || []).length;
}
async function loadAdminProducts() {
  const { data, error } = await supabase.from('products').select('id,title,price,status,profiles(username)').order('created_at',{ascending:false}).limit(50);
  if (error) { $('adminList').textContent = 'Could not load admin listings.'; return; }
  $('adminList').innerHTML = (data || []).map(p => `<div class="admin-row"><div><b>${escapeHTML(p.title)}</b><small>@${escapeHTML(p.profiles?.username || 'seller')} · ${formatPrice(p.price)} · ${escapeHTML(p.status)}</small></div><button class="danger-button" data-delete-product="${p.id}">Remove</button></div>`).join('') || '<p>No listings yet.</p>';
}

$('authForm').addEventListener('submit', async (event) => {
  event.preventDefault(); if (!supabase) return setMessage('authMessage','Add your Supabase details in config.js first.',true);
  const form = new FormData(event.currentTarget); const email = String(form.get('email')).trim(); const password = String(form.get('password'));
  $('authSubmitBtn').disabled = true; setMessage('authMessage', authMode === 'login' ? 'Signing in...' : 'Creating your account...');
  try {
    if (authMode === 'signup') {
      const username = String(form.get('username')).trim().toLowerCase().replace(/[^a-z0-9_]/g,'');
      const whatsapp = String(form.get('whatsapp')).trim();
      if (username.length < 3) throw new Error('Username must have at least 3 letters or numbers.');
      if (cleanPhone(whatsapp).length < 12) throw new Error('Enter a valid Ghana WhatsApp number, for example 0241234567.');
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { username, whatsapp } } });
      if (error) throw error;
      if (data.session) { closeAuth(); showToast('Account created. Welcome to PROMZY MARKET!'); }
      else setMessage('authMessage','Account created. Check your email to confirm it, then log in.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error;
      closeAuth(); showToast('You are logged in.');
    }
    event.currentTarget.reset();
  } catch (error) { setMessage('authMessage', error.message || 'Something went wrong.', true); }
  finally { $('authSubmitBtn').disabled = false; }
});

$('productForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase || !currentUser || !currentProfile) return setMessage('productMessage','Log in and make sure your seller profile is ready.',true);
  const form = new FormData(event.currentTarget); const file = form.get('photo');
  if (!(file instanceof File) || !file.size) return setMessage('productMessage','Choose a product photo.',true);
  if (file.size > 5 * 1024 * 1024) return setMessage('productMessage','Image must be 5 MB or smaller.',true);
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return setMessage('productMessage','Use a JPG, PNG or WebP image.',true);
  const button = $('publishBtn'); button.disabled = true; setMessage('productMessage','Uploading your product...');
  try {
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g,'-');
    const path = `${currentUser.id}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if (uploadError) throw uploadError;
    const { data: publicData } = supabase.storage.from('product-images').getPublicUrl(path);
    const { error } = await supabase.from('products').insert({ seller_id: currentUser.id, title: String(form.get('title')).trim(), description: String(form.get('description') || '').trim(), price: Number(form.get('price')), category: String(form.get('category')), image_url: publicData.publicUrl });
    if (error) { await supabase.storage.from('product-images').remove([path]); throw error; }
    event.currentTarget.reset(); setMessage('productMessage','Your product is live on PROMZY MARKET.'); showToast('Product published successfully!');
    await Promise.all([loadProducts(),loadSellerProducts()]);
    $('products').scrollIntoView({behavior:'smooth'});
  } catch (error) { console.error(error); setMessage('productMessage',error.message || 'Could not publish product.',true); }
  finally { button.disabled = false; }
});

$('adminList').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete-product]'); if (!button || !isAdmin) return;
  if (!confirm('Remove this product from PROMZY MARKET?')) return;
  const { error } = await supabase.from('products').delete().eq('id',button.dataset.deleteProduct);
  if (error) showToast('Could not remove product: ' + error.message);
  else { showToast('Product removed.'); await Promise.all([loadAdminProducts(),loadProducts()]); }
});

$('authOpenBtn').addEventListener('click',() => openAuth('signup'));
$('sellStartBtn').addEventListener('click',() => currentUser ? $('sellerArea').scrollIntoView({behavior:'smooth'}) : openAuth('signup'));
$('authCloseBtn').addEventListener('click',closeAuth);
$('authModal').addEventListener('click',(e) => { if (e.target === $('authModal')) closeAuth(); });
document.querySelectorAll('.auth-tabs button').forEach(b => b.addEventListener('click',() => setAuthMode(b.dataset.mode)));
$('accountBtn').addEventListener('click',() => $('sellerArea').scrollIntoView({behavior:'smooth'}));
$('signOutBtn').addEventListener('click',async () => { await supabase.auth.signOut(); showToast('Signed out.'); });
$('refreshBtn').addEventListener('click',loadProducts);
$('searchInput').addEventListener('input',renderProducts);
$('categoryFilter').addEventListener('change',renderProducts);
$('sortFilter').addEventListener('change',renderProducts);
$('themeBtn').addEventListener('click',() => { document.body.classList.toggle('light-theme'); $('themeBtn').textContent = document.body.classList.contains('light-theme') ? '☀' : '☾'; });

if (!supabase) setConfiguredNotice();
else {
  supabase.auth.getSession().then(async ({data}) => { currentUser = data.session?.user || null; if (currentUser) await loadProfile(currentUser); updateAccountUI(); await loadProducts(); });
  supabase.auth.onAuthStateChange(async (_event, session) => {
    currentUser = session?.user || null;
    if (currentUser) await loadProfile(currentUser); else { currentProfile = null; isAdmin = false; }
    updateAccountUI();
  });
  loadProducts();
}
