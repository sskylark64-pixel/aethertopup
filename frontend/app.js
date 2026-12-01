const API_BASE_URL = 'https://URL-VERCEL-KAMU.vercel.app/api';
const socket = typeof io !== 'undefined' ? io('https://URL-VERCEL-KAMU.vercel.app') : null;

let gamesCatalog = [];
let selectedGame = null;
let selectedProduct = null;
let selectedPayment = 'QRIS';
let verifiedNickname = '';

// 1. Muat Katalog Game dari Backend & Database Neon
async function initApp() {
  try {
    const res = await fetch(`${API_BASE_URL}/games`);
    const json = await res.json();
    if (!json.success || !json.data.length) {
      document.getElementById('game-list').innerHTML =
        `<div class="col-span-full text-rose-400 text-sm">Data game kosong di database.</div>`;
      return;
    }

    gamesCatalog = json.data;
    renderGames();
    selectGame(gamesCatalog[0].id);
  } catch (err) {
    document.getElementById('game-list').innerHTML =
      `<div class="col-span-full text-rose-400 text-sm">Gagal terhubung ke server backend (port 5000).</div>`;
  }
}

function renderGames() {
  const container = document.getElementById('game-list');
  container.innerHTML = gamesCatalog.map(g => `
    <button type="button" onclick="selectGame('${g.id}')" id="game-card-${g.id}"
      class="game-card p-4 rounded-2xl border border-white/10 bg-slate-900/60 text-left hover:border-cyan-400/50 transition">
      <div class="text-[11px] font-bold text-cyan-400 uppercase">${g.code}</div>
      <div class="font-bold text-sm text-white mt-1">${g.name}</div>
    </button>
  `).join('');
}

function selectGame(gameId) {
  selectedGame = gamesCatalog.find(g => g.id === gameId);
  selectedProduct = null;
  verifiedNickname = '';
  document.getElementById('nickname-badge').classList.add('hidden');
  document.getElementById('sum-nick').textContent = '-';

  // Sorot kartu game aktif
  document.querySelectorAll('.game-card').forEach(el => {
    el.classList.remove('border-cyan-400', 'bg-cyan-500/10');
    el.classList.add('border-white/10');
  });
  const activeCard = document.getElementById(`game-card-${gameId}`);
  if (activeCard) {
    activeCard.classList.remove('border-white/10');
    activeCard.classList.add('border-cyan-400', 'bg-cyan-500/10');
  }

  // Isi dropdown server
  const serverSelect = document.getElementById('server-select');
  serverSelect.innerHTML = selectedGame.servers
    .map(srv => `<option value="${srv}">${srv}</option>`)
    .join('');

  // Render daftar produk game
  const prodContainer = document.getElementById('product-list');
  prodContainer.innerHTML = selectedGame.products.map(p => `
    <button type="button" onclick="selectProduct('${p.id}')" id="prod-card-${p.id}"
      class="prod-card p-3.5 rounded-xl border border-white/10 bg-slate-950 text-left hover:border-cyan-400/50 transition flex items-center justify-between">
      <div>
        <div class="font-bold text-xs text-white">${p.name}</div>
        <div class="text-[11px] text-slate-400 capitalize">${p.category}</div>
      </div>
      <div class="font-extrabold text-xs text-cyan-400">Rp ${p.sellingPrice.toLocaleString('id-ID')}</div>
    </button>
  `).join('');

  if (selectedGame.products.length > 0) {
    selectProduct(selectedGame.products[0].id);
  }
  updateSummary();
}

function selectProduct(productId) {
  selectedProduct = selectedGame.products.find(p => p.id === productId);

  document.querySelectorAll('.prod-card').forEach(el => {
    el.classList.remove('border-cyan-400', 'bg-cyan-500/10');
    el.classList.add('border-white/10');
  });
  const activeProd = document.getElementById(`prod-card-${productId}`);
  if (activeProd) {
    activeProd.classList.remove('border-white/10');
    activeProd.classList.add('border-cyan-400', 'bg-cyan-500/10');
  }
  updateSummary();
}

function selectPayment(method) {
  selectedPayment = method;
  document.querySelectorAll('.pay-btn').forEach(el => {
    el.classList.remove('border-cyan-400', 'bg-cyan-500/10');
    el.classList.add('border-white/10', 'bg-slate-950');
  });
  const activePay = document.getElementById(`pay-${method}`);
  if (activePay) {
    activePay.classList.remove('border-white/10', 'bg-slate-950');
    activePay.classList.add('border-cyan-400', 'bg-cyan-500/10');
  }
  updateSummary();
}

function updateSummary() {
  document.getElementById('sum-game').textContent = selectedGame ? selectedGame.name : '-';
  document.getElementById('sum-item').textContent = selectedProduct ? selectedProduct.name : '-';
  document.getElementById('sum-method').textContent = selectedPayment;

  if (selectedProduct) {
    const fee = selectedPayment === 'QRIS' ? Math.ceil(selectedProduct.sellingPrice * 0.007) : 2500;
    const total = selectedProduct.sellingPrice + fee;
    document.getElementById('sum-total').textContent = `Rp ${total.toLocaleString('id-ID')}`;
  } else {
    document.getElementById('sum-total').textContent = 'Rp 0';
  }
}

// 2. Cek Nickname UID ke Backend
async function checkUid() {
  const uid = document.getElementById('uid-input').value.trim();
  const server = document.getElementById('server-select').value;
  if (!uid) return alert('Masukkan UID terlebih dahulu!');

  const btn = document.getElementById('check-uid-btn');
  btn.textContent = 'Mengecek...';

  try {
    const res = await fetch(`${API_BASE_URL}/check-uid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: selectedGame.id, uid, server })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Akun tidak ditemukan');

    verifiedNickname = data.nickname;
    const badge = document.getElementById('nickname-badge');
    badge.textContent = `Nickname: ${verifiedNickname}`;
    badge.classList.remove('hidden');
    document.getElementById('sum-nick').textContent = verifiedNickname;
  } catch (err) {
    alert(err.message);
  } finally {
    btn.textContent = 'Cek Nickname Akun';
  }
}

// 3. Buat Pesanan & Simpan ke Database Neon via Backend
async function createOrder() {
  const uid = document.getElementById('uid-input').value.trim();
  const server = document.getElementById('server-select').value;

  if (!uid) return alert('Isi UID akun terlebih dahulu!');
  if (!selectedProduct) return alert('Pilih nominal top-up terlebih dahulu!');

  const buyBtn = document.getElementById('buy-btn');
  buyBtn.disabled = true;
  buyBtn.textContent = 'Memproses Pesanan...';

  try {
    const res = await fetch(`${API_BASE_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: selectedProduct.id,
        uid,
        server,
        nickname: verifiedNickname || `Player_${uid}`,
        paymentMethod: selectedPayment
      })
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Gagal membuat transaksi');

    const trx = json.data;
    document.getElementById('modal-invoice-no').textContent = trx.invoiceNumber;
    document.getElementById('modal-status').textContent = trx.status;
    document.getElementById('modal-amount').textContent = `Rp ${trx.totalAmount.toLocaleString('id-ID')}`;
    document.getElementById('modal-qr-code').textContent = trx.qrString || trx.paymentRef;
    document.getElementById('invoice-modal').classList.remove('hidden');

    // Dengarkan update real-time dari Socket.io
    if (socket) {
      socket.emit('join_invoice', trx.invoiceNumber);
      socket.off('status_updated');
      socket.on('status_updated', (update) => {
        document.getElementById('modal-status').textContent = update.status;
      });
    }
  } catch (err) {
    alert(err.message);
  } finally {
    buyBtn.disabled = false;
    buyBtn.textContent = 'Beli Sekarang';
  }
}

function closeModal() {
  document.getElementById('invoice-modal').classList.add('hidden');
}

// 4. Lacak Pesanan Langsung dari Database Neon
async function trackOrder() {
  const inv = document.getElementById('track-input').value.trim();
  if (!inv) return alert('Masukkan nomor invoice!');

  const box = document.getElementById('track-result');
  try {
    const res = await fetch(`${API_BASE_URL}/orders/${encodeURIComponent(inv)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Invoice tidak ditemukan');

    const d = json.data;
    box.innerHTML = `
      <div class="font-bold text-cyan-400">${d.invoiceNumber} — ${d.status}</div>
      <div>Item: ${d.product.name} | UID: ${d.targetUid} (${d.targetServer})</div>
      <div>Total: Rp ${d.totalAmount.toLocaleString('id-ID')}</div>
    `;
    box.classList.remove('hidden');
  } catch (err) {
    box.innerHTML = `<div class="text-rose-400">${err.message}</div>`;
    box.classList.remove('hidden');
  }
}

initApp();