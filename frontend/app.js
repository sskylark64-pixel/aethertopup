const API_BASE_URL = 'https://aethertopup.vercel.app/api';

let gamesData = [];
let selectedGame = null;
let selectedProduct = null;
let selectedPayment = 'QRIS';
let activeInvoice = null;
let statusPollInterval = null;

// Inisialisasi saat halaman dimuat
document.addEventListener('DOMContentLoaded', () => {
  fetchGames();
});

// 1. Ambil Daftar Game & Produk dari Backend
async function fetchGames() {
  const grid = document.getElementById('game-grid');
  try {
    const res = await fetch(`${API_BASE_URL}/games`);
    const json = await res.json();
    gamesData = json.data || [];

    if (!gamesData.length) {
      grid.innerHTML = `<p class="col-span-full text-center text-slate-400 py-8">Belum ada game tersedia.</p>`;
      return;
    }

    grid.innerHTML = gamesData.map(game => `
      <div onclick="selectGame('${game.id}')" id="game-card-${game.id}"
        class="game-card cursor-pointer rounded-2xl p-4 bg-slate-900/70 border border-white/10 hover:border-cyan-400/60 transition flex flex-col items-center text-center gap-3">
        <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-white/10 flex items-center justify-center text-2xl font-extrabold text-cyan-400">
          ${game.name.substring(0, 2).toUpperCase()}
        </div>
        <div>
          <h3 class="font-bold text-sm text-white">${game.name}</h3>
          <p class="text-[11px] text-slate-400 mt-0.5">${game.publisher || 'Official Top-Up'}</p>
        </div>
      </div>
    `).join('');

    selectGame(gamesData[0].id);
  } catch (err) {
    console.error(err);
    grid.innerHTML = `<p class="col-span-full text-center text-rose-400 py-8">Gagal memuat katalog game dari server.</p>`;
  }
}

// 2. Pilih Game & Tampilkan Nominal Paket
function selectGame(gameId) {
  selectedGame = gamesData.find(g => g.id === gameId);
  selectedProduct = null;
  updateSummary();

  document.querySelectorAll('.game-card').forEach(el => {
    el.classList.remove('border-cyan-400', 'bg-cyan-950/30', 'ring-2', 'ring-cyan-400/30');
  });
  const activeCard = document.getElementById(`game-card-${gameId}`);
  if (activeCard) {
    activeCard.classList.add('border-cyan-400', 'bg-cyan-950/30', 'ring-2', 'ring-cyan-400/30');
  }

  const serverWrapper = document.getElementById('server-input-wrapper');
  const serverInput = document.getElementById('target-server');
  if (selectedGame && selectedGame.requiresServer) {
    serverWrapper.classList.remove('hidden');
    serverInput.placeholder = selectedGame.serverPlaceholder || 'Masukkan Server / Zone ID';
  } else {
    serverWrapper.classList.add('hidden');
    serverInput.value = '';
  }

  const productGrid = document.getElementById('product-grid');
  const products = (selectedGame?.products || []).filter(p => p.isActive !== false);

  if (!products.length) {
    productGrid.innerHTML = `<p class="col-span-full text-slate-400 text-xs">Paket top-up belum tersedia untuk game ini.</p>`;
    return;
  }

  productGrid.innerHTML = products.map(p => `
    <div onclick="selectProduct('${p.id}')" id="prod-card-${p.id}"
      class="prod-card cursor-pointer rounded-xl p-3.5 bg-slate-950/80 border border-white/10 hover:border-cyan-400/50 transition flex flex-col justify-between gap-2">
      <div class="font-semibold text-xs sm:text-sm text-white">${p.name}</div>
      <div class="text-cyan-400 font-bold text-xs sm:text-sm">Rp ${p.sellingPrice.toLocaleString('id-ID')}</div>
    </div>
  `).join('');
}

// 3. Pilih Nominal Item
function selectProduct(productId) {
  if (!selectedGame) return;
  selectedProduct = selectedGame.products.find(p => p.id === productId);

  document.querySelectorAll('.prod-card').forEach(el => {
    el.classList.remove('border-cyan-400', 'bg-cyan-950/40', 'ring-2', 'ring-cyan-400/30');
  });
  const activeProd = document.getElementById(`prod-card-${productId}`);
  if (activeProd) {
    activeProd.classList.add('border-cyan-400', 'bg-cyan-950/40', 'ring-2', 'ring-cyan-400/30');
  }

  updateSummary();
}

// 4. Pilih Metode Pembayaran
function selectPayment(method, el) {
  selectedPayment = method;
  document.querySelectorAll('.pay-card').forEach(card => {
    card.classList.remove('border-cyan-400', 'bg-cyan-950/40');
  });
  if (el) {
    el.classList.add('border-cyan-400', 'bg-cyan-950/40');
  }
  updateSummary();
}

// 5. Cek Validasi UID Pemain
async function verifyUid() {
  const uid = document.getElementById('target-uid').value.trim();
  const server = document.getElementById('target-server').value.trim();
  const statusEl = document.getElementById('uid-status');

  if (!selectedGame || !uid) {
    statusEl.textContent = 'Masukkan User ID terlebih dahulu.';
    statusEl.className = 'text-xs text-amber-400 mt-1.5';
    return;
  }

  statusEl.textContent = 'Mengecek ID pemain...';
  statusEl.className = 'text-xs text-slate-400 mt-1.5';

  try {
    const res = await fetch(`${API_BASE_URL}/check-uid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameSlug: selectedGame.slug, uid, server })
    });
    const data = await res.json();
    if (res.ok && data.valid) {
      statusEl.textContent = `✓ Akun ditemukan: ${data.nickname || uid}`;
      statusEl.className = 'text-xs text-emerald-400 font-semibold mt-1.5';
    } else {
      statusEl.textContent = data.error || 'Format UID tidak valid.';
      statusEl.className = 'text-xs text-rose-400 mt-1.5';
    }
  } catch {
    statusEl.textContent = 'Gagal memverifikasi UID.';
    statusEl.className = 'text-xs text-rose-400 mt-1.5';
  }
}

// 6. Perbarui Ringkasan Pesanan
function updateSummary() {
  const sumGame = document.getElementById('summary-game');
  const sumItem = document.getElementById('summary-item');
  const sumPay = document.getElementById('summary-payment');
  const sumTotal = document.getElementById('summary-total');

  if (sumGame) sumGame.textContent = selectedGame ? selectedGame.name : '-';
  if (sumItem) sumItem.textContent = selectedProduct ? selectedProduct.name : '-';
  if (sumPay) sumPay.textContent = selectedPayment || '-';
  if (sumTotal) {
    sumTotal.textContent = selectedProduct
      ? `Rp ${selectedProduct.sellingPrice.toLocaleString('id-ID')}`
      : 'Rp 0';
  }
}

// 7. Buat Pesanan & Tampilkan Modal Invoice
async function submitOrder() {
  const uid = document.getElementById('target-uid').value.trim();
  const server = document.getElementById('target-server').value.trim() || '-';
  const contact = document.getElementById('buyer-contact')?.value.trim() || '';

  if (!selectedGame || !selectedProduct) {
    alert('Silakan pilih game dan nominal top-up terlebih dahulu.');
    return;
  }
  if (!uid) {
    alert('Silakan masukkan User ID akun game kamu.');
    return;
  }
  if (selectedGame.requiresServer && server === '-') {
    alert('Silakan masukkan Server / Zone ID akun game kamu.');
    return;
  }

  const btn = document.getElementById('checkout-btn');
  btn.disabled = true;
  btn.textContent = 'Memproses Pesanan...';

  try {
    const res = await fetch(`${API_BASE_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: selectedProduct.id,
        targetUid: uid,
        targetServer: server,
        paymentMethod: selectedPayment,
        buyerContact: contact
      })
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Gagal membuat transaksi.');
      return;
    }

    const trx = data.data || data.transaction || data;
    activeInvoice = trx.invoiceNumber;
    showInvoiceModal(trx);
    startStatusPolling(activeInvoice);
  } catch (err) {
    console.error(err);
    alert('Terjadi kesalahan koneksi ke server.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Beli Sekarang';
  }
}

// 8. Modal Invoice & Simulasi Pembayaran
function showInvoiceModal(trx) {
  const modal = document.getElementById('invoice-modal');
  document.getElementById('inv-number').textContent = trx.invoiceNumber;
  document.getElementById('inv-target').textContent = `${trx.targetUid} (${trx.targetServer})`;
  document.getElementById('inv-amount').textContent = `Rp ${trx.totalAmount.toLocaleString('id-ID')}`;
  updateInvoiceStatusBadge(trx.status);
  modal.classList.remove('hidden');
}

function closeInvoiceModal() {
  document.getElementById('invoice-modal').classList.add('hidden');
  if (statusPollInterval) clearInterval(statusPollInterval);
}

function updateInvoiceStatusBadge(status) {
  const badge = document.getElementById('inv-status');
  const payBtn = document.getElementById('simulate-pay-btn');
  badge.textContent = status;

  if (status === 'SUCCESS') {
    badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400';
    if (payBtn) payBtn.classList.add('hidden');
  } else if (status === 'FAILED') {
    badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400';
    if (payBtn) payBtn.classList.add('hidden');
  } else {
    badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400';
    if (payBtn) {
      payBtn.classList.remove('hidden');
      payBtn.disabled = false;
      payBtn.textContent = 'Simulasi Bayar Lunas';
    }
  }
}

async function simulatePayment() {
  if (!activeInvoice) return;
  const payBtn = document.getElementById('simulate-pay-btn');
  payBtn.disabled = true;
  payBtn.textContent = 'Memverifikasi Pembayaran...';

  try {
    const res = await fetch(`${API_BASE_URL}/orders/${activeInvoice}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const json = await res.json();
    if (res.ok && json.data) {
      updateInvoiceStatusBadge(json.data.status);
      if (statusPollInterval) clearInterval(statusPollInterval);
    } else {
      alert(json.error || 'Gagal memproses simulasi pembayaran.');
      payBtn.disabled = false;
      payBtn.textContent = 'Simulasi Bayar Lunas';
    }
  } catch {
    alert('Terjadi kesalahan koneksi saat simulasi pembayaran.');
    payBtn.disabled = false;
    payBtn.textContent = 'Simulasi Bayar Lunas';
  }
}

function startStatusPolling(invoiceNumber) {
  if (statusPollInterval) clearInterval(statusPollInterval);
  statusPollInterval = setInterval(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${invoiceNumber}`);
      if (!res.ok) return;
      const json = await res.json();
      const trx = json.data || json;
      if (trx && trx.status) {
        updateInvoiceStatusBadge(trx.status);
        if (trx.status === 'SUCCESS' || trx.status === 'FAILED') {
          clearInterval(statusPollInterval);
        }
      }
    } catch {}
  }, 3000);
}