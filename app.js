```javascript
const client = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
let state = { user: null, profile: null, products: [], sales: [], expenses: [], cart: [] };
let html5QrCode = null;
let currentLang = localStorage.getItem('pos_lang') || 'bn';

const $ = (id) => document.getElementById(id);
const fmt = (n) => '৳' + Number(n || 0).toLocaleString('en-IN');

function showMsg(el, text, isErr = false) {
  el.textContent = text;
  el.className = 'msg ' + (isErr ? 'error' : 'success');
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// Theme & Password Toggle
const themeBtn = $('themeToggle');
if (localStorage.getItem('pos_theme') === 'dark') {
  document.documentElement.setAttribute('data-theme', 'dark');
  themeBtn.textContent = '☀️ Light';
}
themeBtn.onclick = () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('pos_theme', 'light');
    themeBtn.textContent = '🌙 Dark';
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('pos_theme', 'dark');
    themeBtn.textContent = '☀️ Light';
  }
};

$('togglePw').onclick = () => {
  const pw = $('password');
  pw.type = pw.type === 'password' ? 'text' : 'password';
};

// Language Toggle
const dict = {
  bn: {
    subtitle: 'অনলাইন POS, স্টক ও লাভ-ক্ষতি ম্যানেজমেন্ট',
    loginTitle: '🔐 অ্যাকাউন্ট লগইন',
    loginBtn: 'Login করুন',
    tabDash: '📊 ড্যাশবোর্ড',
    tabProd: '📦 পণ্য ও স্টক',
    tabSale: '🛒 নতুন বিক্রয়',
    tabHist: '🧾 বিক্রয় ও ইনভয়েস',
    tabExp: '💸 খরচ ও লাভ',
    totProd: 'মোট পণ্য',
    totStock: 'স্টকে ইউনিট',
    totSale: 'মোট বিক্রয়',
    netProfit: 'নিট লাভ (লাভ - খরচ)',
    totDue: 'মোট বাকি',
    lowStockTitle: '⚠️ কম স্টক সতর্কতা (৫টির নিচে)'
  },
  en: {
    subtitle: 'Online POS, Stock & Profit Management',
    loginTitle: '🔐 Account Login',
    loginBtn: 'Sign In',
    tabDash: '📊 Dashboard',
    tabProd: '📦 Products & Stock',
    tabSale: '🛒 New Sale',
    tabHist: '🧾 Sales & Invoice',
    tabExp: '💸 Expenses & Profit',
    totProd: 'Total Products',
    totStock: 'Units in Stock',
    totSale: 'Total Sales',
    netProfit: 'Net Profit (Profit - Expense)',
    totDue: 'Total Due',
    lowStockTitle: '⚠️ Low Stock Alert (Below 5)'
  }
};

function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[currentLang][key]) el.textContent = dict[currentLang][key];
  });
  $('langToggle').textContent = currentLang === 'bn' ? '🌐 EN' : '🌐 বাংলা';
}
$('langToggle').onclick = () => {
  currentLang = currentLang === 'bn' ? 'en' : 'bn';
  localStorage.setItem('pos_lang', currentLang);
  applyLang();
};
applyLang();

// Tabs
document.querySelectorAll('[data-tab]').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('primary'));
    btn.classList.add('primary');
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    $(btn.dataset.tab).classList.add('active');
  };
});

// Auth
$('login').onclick = async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email || !password) return showMsg($('authMsg'), 'ইমেইল এবং পাসওয়ার্ড দিন!', true);
  $('login').textContent = 'লগইন হচ্ছে...';
  const { error } = await client.auth.signInWithPassword({ email, password });
  $('login').textContent = currentLang === 'bn' ? 'Login করুন' : 'Sign In';
  if (error) return showMsg($('authMsg'), error.message, true);
  init();
};

$('logout').onclick = async () => {
  await client.auth.signOut();
  location.reload();
};

async function init() {
  const { data: { session } } = await client.auth.getSession();
  if (!session) {
    $('auth').classList.remove('hidden');
    $('app').classList.add('hidden');
    $('userbar').classList.add('hidden');
    return;
  }
  state.user = session.user;
  const { data: profile } = await client.from('profiles').select('*').eq('id', state.user.id).single();
  state.profile = profile;
  $('useremail').textContent = `${state.user.email} (${profile?.role || 'staff'})`;
  $('auth').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('userbar').classList.remove('hidden');
  loadAll();
}

async function loadAll() {
  if (!state.profile?.shop_id) return;
  const sid = state.profile.shop_id;
  const [pRes, sRes, eRes] = await Promise.all([
    client.from('products').select('*').eq('shop_id', sid).order('created_at', { ascending: false }),
    client.from('sales').select('*').eq('shop_id', sid).order('created_at', { ascending: false }),
    client.from('expenses').select('*').eq('shop_id', sid).order('created_at', { ascending: false })
  ]);
  state.products = pRes.data || [];
  state.sales = sRes.data || [];
  state.expenses = eRes.data || [];
  renderAll();
}

function renderAll() {
  const totalStock = state.products.reduce((a, b) => a + Number(b.stock || 0), 0);
  const totalSales = state.sales.reduce((a, b) => a + Number(b.total || 0), 0);
  const totalDue = state.sales.reduce((a, b) => a + Math.max(0, Number(b.total || 0) - Number(b.paid || 0)), 0);
  const totalExpense = state.expenses.reduce((a, b) => a + Number(b.amount || 0), 0);

  let grossProfit = 0;
  state.sales.forEach(s => {
    const items = Array.isArray(s.items) ? s.items : [];
    items.forEach(it => {
      grossProfit += (Number(it.price || 0) - Number(it.cost || 0)) * Number(it.qty || 1);
    });
  });
  const netProfit = grossProfit - totalExpense;

  $('statProducts').textContent = state.products.length;
  $('statStock').textContent = totalStock;
  $('statSales').textContent = fmt(totalSales);
  $('statDue').textContent = fmt(totalDue);
  $('statProfit').textContent = fmt(netProfit);

  const low = state.products.filter(p => Number(p.stock) < 5);
  $('lowStock').innerHTML = low.length
    ? low.map(p => `<div style="padding:6px 0; border-bottom:1px solid var(--line);">⚠️ <b>${p.name}</b> — বাকি আছে মাত্র <span style="color:var(--red); font-weight:700;">${p.stock}</span> পিস</div>`).join('')
    : '<span class="muted">সব পণ্যের পর্যাপ্ত স্টক রয়েছে।</span>';

  renderProducts();
  renderSaleProducts();
  renderHistory();
  renderExpenses();
}

// Products
$('productForm').onsubmit = async (e) => {
  e.preventDefault();
  const warranty = $('pwarranty').value.trim();
  const baseSku = $('psku').value.trim();
  const fullSku = warranty ? `${baseSku} [W: ${warranty}]` : baseSku;

  const payload = {
    shop_id: state.profile.shop_id,
    name: $('pname').value.trim(),
    sku: fullSku,
    cost_price: Number($('pcost').value),
    sell_price: Number($('pprice').value),
    stock: Number($('pqty').value)
  };
  const { error } = await client.from('products').insert(payload);
  if (error) return showMsg($('appMsg'), error.message, true);
  e.target.reset();
  showMsg($('appMsg'), '✅ পণ্য সফলভাবে যোগ হয়েছে!');
  loadAll();
};

function renderProducts() {
  const q = $('productSearch').value.toLowerCase();
  const list = state.products.filter(p => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  $('productRows').innerHTML = list.map(p => {
    const wMatch = (p.sku || '').match(/\[W:\s*(.*?)\]/);
    const wText = wMatch ? wMatch[1] : '-';
    const cleanSku = (p.sku || '').replace(/\[W:.*?\]/, '').trim() || '-';
    return `<tr>
      <td><b>${p.name}</b></td>
      <td>${cleanSku}</td>
      <td>${wText}</td>
      <td>${fmt(p.cost_price)}</td>
      <td>${fmt(p.sell_price)}</td>
      <td><b>${p.stock}</b></td>
      <td><button type="button" class="btn danger" style="padding:4px 9px;" onclick="delProduct('${p.id}')">মুছুন</button></td>
    </tr>`;
  }).join('');
}
$('productSearch').oninput = renderProducts;

window.delProduct = async (id) => {
  if (!confirm('পণ্যটি মুছে ফেলতে চান?')) return;
  await client.from('products').delete().eq('id', id);
  loadAll();
};

// Sales & Cart
function renderSaleProducts() {
  const q = $('saleSearch').value.toLowerCase();
  const list = state.products.filter(p => p.stock > 0 && (p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q)));
  $('saleProducts').innerHTML = list.slice(0, 15).map(p => `
    <div class="row" style="justify-content:space-between; padding:8px; border-bottom:1px solid var(--line);">
      <div><b>${p.name}</b> <small class="muted">(${p.sku || 'No SKU'}) • স্টক: ${p.stock}</small><br><span style="color:var(--green); font-weight:600;">${fmt(p.sell_price)}</span></div>
      <button type="button" class="btn primary" style="padding:5px 12px;" onclick="addToCart('${p.id}')">+ যোগ</button>
    </div>
  `).join('') || '<p class="muted">কোনো পণ্য পাওয়া যায়নি</p>';
}
$('saleSearch').oninput = () => {
  const val = $('saleSearch').value.trim();
  const exact = state.products.find(p => p.stock > 0 && p.sku && p.sku.split(' ')[0].toLowerCase() === val.toLowerCase() && val.length >= 4);
  if (exact) {
    addToCart(exact.id);
    $('saleSearch').value = '';
  }
  renderSaleProducts();
};

window.addToCart = (id) => {
  const prod = state.products.find(p => p.id === id);
  if (!prod) return;
  const exist = state.cart.find(c => c.id === id);
  if (exist) {
    if (exist.qty < prod.stock) exist.qty++;
  } else {
    state.cart.push({ id: prod.id, name: prod.name, sku: prod.sku || '', cost: prod.cost_price, price: prod.sell_price, qty: 1 });
  }
  renderCart();
};

function renderCart() {
  if (!state.cart.length) {
    $('cart').innerHTML = '<span class="muted">কার্ট খালি</span>';
    $('saleTotal').textContent = 'সর্বমোট: ৳০';
    return;
  }
  let total = 0;
  $('cart').innerHTML = state.cart.map((c, i) => {
    total += c.price * c.qty;
return <div class="row" style="justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--line);"> <div><b>${c.name}</b><br><small>${fmt(c.price)} × ${c.qty}</small></div> <div class="row"> <button type="button" class="btn" style="padding:2px 8px;" onclick="changeQty(${i},-1)">-</button> <b>${c.qty}</b> <button type="button" class="btn" style="padding:2px 8px;" onclick="changeQty(${i},1)">+</button> </div> </div>;
}).join('');
$('saleTotal').textContent = 'সর্বমোট: ' + fmt(total);
$('paid').value = total;
}
window.changeQty = (i, d) => {
const item = state.cart[i];
const prod = state.products.find(p => p.id === item.id);
item.qty += d;
if (item.qty <= 0) state.cart.splice(i, 1);
else if (prod && item.qty > prod.stock) item.qty = prod.stock;
renderCart();
};
$('checkout').onclick = async () => {
if (!state.cart.length) return showMsg($('appMsg'), 'কার্টে অন্তত একটি পণ্য যোগ করুন!', true);
const total = state.cart.reduce((a, b) => a + b.price * b.qty, 0);
const paid = Number($('paid').value || 0);
const cname = $('customer').value.trim() || 'Walk-in Customer';
const cphone = $('customerPhone').value.trim();
const fullCustomer = cphone ? ${cname} (${cphone}) : cname;
const saleData = {
shop_id: state.profile.shop_id,
customer_name: fullCustomer,
total,
paid,
items: state.cart
};
const { data, error } = await client.from('sales').insert(saleData).select().single();
if (error) return showMsg($('appMsg'), error.message, true);
for (const item of state.cart) {
const prod = state.products.find(p => p.id === item.id);
if (prod) {
await client.from('products').update({ stock: Math.max(0, prod.stock - item.qty) }).eq('id', prod.id);
}
}
state.cart = [];
$('customer').value = '';
$('customerPhone').value = '';
renderCart();
await loadAll();
showInvoice(data || saleData);
};
// History & Invoice Print
function renderHistory() {
$('saleRows').innerHTML = state.sales.map((s, idx) => {
const due = Math.max(0, Number(s.total) - Number(s.paid));
return `
${new Date(s.created_at).toLocaleDateString('bn-BD')}
${s.customer_name || 'Walk-in'}
${fmt(s.total)}
${fmt(s.paid)}
${fmt(due)}
🖨️ ইনভয়েস
`;
}).join('');
}
window.viewInvoiceByIndex = (idx) => showInvoice(state.sales[idx]);
function showInvoice(sale) {
const due = Math.max(0, Number(sale.total) - Number(sale.paid));
const items = Array.isArray(sale.items) ? sale.items : [];
$('invoiceContent').innerHTML = `

Smart Shop BD
মোবাইল: 01987046529 | ইমেইল: mdmarufuli226@gmail.com
Cash Memo / Customer Invoice


কাস্টমার: ${sale.customer_name || 'Walk-in Customer'}
তারিখ: ${new Date(sale.created_at || Date.now()).toLocaleString('bn-BD')}
${items.map(it => `
</tr>`).join('')}

পণ্যের বিবরণ ও ওয়ারেন্টি	দর	পরিমাণ	মোট
\({it.name} <small>\){it.sku || ''}	${fmt(it.price)}	${it.qty}	${fmt(it.price * it.qty)}

সর্বমোট বিল: ${fmt(sale.total)}
পরিশোধ: ${fmt(sale.paid)}
বাকি (Due): ${fmt(due)}
ধন্যবাদ! আবার আসবেন — Smart Shop BD
`;
$('invoiceModal').classList.remove('hidden');
}
// Expenses
$('expenseForm').onsubmit = async (e) => {
e.preventDefault();
const payload = {
shop_id: state.profile.shop_id,
title: $('expenseTitle').value.trim(),
amount: Number($('expenseAmount').value)
};
const { error } = await client.from('expenses').insert(payload);
if (error) return showMsg($('appMsg'), error.message, true);
e.target.reset();
loadAll();
};
function renderExpenses() {
$('expenseRows').innerHTML = state.expenses.map(ex => <div class="row" style="justify-content:space-between; padding:8px; border-bottom:1px solid var(--line);"> <span>${ex.title} <small class="muted">(${new Date(ex.created_at).toLocaleDateString('bn-BD')})</small></span> <b style="color:var(--red);">${fmt(ex.amount)}</b> </div>).join('');
}
// Camera Barcode Scanner
window.openScanner = (targetInputId) => {
$('scannerModal').classList.remove('hidden');
html5QrCode = new Html5Qrcode("reader");
html5QrCode.start({ facingMode: "environment" }, { fps: 10, qrbox: 250 }, (decodedText) => {
$(targetInputId).value = decodedText;
$(targetInputId).dispatchEvent(new Event('input'));
closeScanner();
}).catch(() => {});
};
window.closeScanner = () => {
if (html5QrCode) {
html5QrCode.stop().catch(() => {});
html5QrCode = null;
}
$('scannerModal').classList.add('hidden');
};
init();
