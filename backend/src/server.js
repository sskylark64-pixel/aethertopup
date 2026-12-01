require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const prisma = require('./config/db');
const gameController = require('./controllers/gameController');

const app = express();
const server = http.createServer(app);

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
}));
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || '*',
    methods: ['GET', 'POST']
  }
});

app.set('io', io);

// Rute Cek Status Server Utama
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    service: 'AetherTopUp Backend API',
    timestamp: new Date().toISOString()
  });
});

// 1. Ambil Daftar Game & Produk
const fallbackGetGames = async (req, res) => {
  try {
    const games = await prisma.game.findMany({
      where: { isActive: true },
      include: {
        products: {
          where: { isActive: true },
          orderBy: { sellingPrice: 'asc' }
        }
      }
    });
    res.json({ success: true, data: games });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memuat daftar game' });
  }
};

// 2. Cek Validasi UID Pemain
const fallbackCheckUid = (req, res) => {
  const { uid } = req.body;
  if (!uid || uid.length < 4) {
    return res.status(400).json({ valid: false, error: 'UID minimal 4 karakter' });
  }
  res.json({ valid: true, nickname: `Player_${uid}` });
};

// 3. Buat Pesanan & Simpan ke Database Neon (Sesuai Model Transaction di schema.prisma)
const createOrderHandler = async (req, res) => {
  try {
    const { productId, targetUid, targetServer, targetNickname, paymentMethod } = req.body;

    if (!productId || !targetUid) {
      return res.status(400).json({ error: 'Produk dan User ID wajib diisi' });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { game: true }
    });

    if (!product) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' });
    }

    const amount = product.sellingPrice;
    const fee = paymentMethod === 'QRIS' ? 0 : 1000;
    const totalAmount = amount + fee;
    const invoiceNumber = `INV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const transaction = await prisma.transaction.create({
      data: {
        invoiceNumber,
        productId: product.id,
        targetUid: String(targetUid),
        targetServer: targetServer ? String(targetServer) : 'Asia',
        targetNickname: targetNickname || `Player_${targetUid}`,
        amount,
        fee,
        totalAmount,
        paymentMethod: paymentMethod || 'QRIS',
        qrString: `00020101021226620014ID.CO.QRIS.WWW0215AETHERTOPUP0001520458165303360540${totalAmount}5802ID5911AETHERTOPUP6007JAKARTA6304`,
        status: 'PENDING'
      },
      include: {
        product: { include: { game: true } }
      }
    });

    res.status(201).json({ success: true, data: transaction });
  } catch (err) {
    console.error('Error createOrder:', err);
    res.status(500).json({ error: `Gagal membuat transaksi: ${err.message}` });
  }
};

// 4. Cek Status Transaksi berdasarkan Nomor Invoice
const getOrderHandler = async (req, res) => {
  try {
    const trx = await prisma.transaction.findUnique({
      where: { invoiceNumber: req.params.invoice },
      include: { product: { include: { game: true } } }
    });
    if (!trx) {
      return res.status(404).json({ error: 'Invoice tidak ditemukan' });
    }
    res.json({ success: true, data: trx });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memuat status transaksi' });
  }
};

// 5. Simulasi Konfirmasi Pembayaran (PENDING -> SUCCESS)
const simulatePayHandler = async (req, res) => {
  try {
    const updated = await prisma.transaction.update({
      where: { invoiceNumber: req.params.invoice },
      data: {
        status: 'SUCCESS',
        providerRef: `DIGI-${Date.now()}`
      }
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memproses pembayaran' });
  }
};

const handleGetGames = gameController.getGames || gameController.getAllGames || fallbackGetGames;
const handleCheckUid = gameController.checkUid || gameController.validateUid || fallbackCheckUid;

app.get('/api/games', handleGetGames);
app.post('/api/check-uid', handleCheckUid);
app.post('/api/orders', createOrderHandler);
app.get('/api/orders/:invoice', getOrderHandler);
app.post('/api/orders/:invoice/pay', simulatePayHandler);

// Middleware Proteksi Admin
const checkAdmin = (req, res, next) => {
  const key = req.headers['x-admin-key'];
  if (!key || key !== process.env.ADMIN_SECRET_KEY) {
    return res.status(401).json({ error: 'Akses ditolak: Kunci Admin salah' });
  }
  next();
};

// Rute Dashboard Admin
app.get('/api/admin/dashboard', checkAdmin, async (req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      include: { product: { include: { game: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    const products = await prisma.product.findMany({
      include: { game: true },
      orderBy: [{ gameId: 'asc' }, { sellingPrice: 'asc' }]
    });
    res.json({ success: true, transactions, products });
  } catch (err) {
    console.error('Error dashboard admin:', err);
    res.status(500).json({ error: 'Gagal memuat data admin' });
  }
});

// Update Harga Jual Produk dari Dashboard Admin
app.patch('/api/admin/products/:id', checkAdmin, async (req, res) => {
  try {
    const { sellingPrice, isActive } = req.body;
    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        ...(sellingPrice !== undefined && { sellingPrice: Number(sellingPrice) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) })
      }
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('Error update produk:', err);
    res.status(500).json({ error: 'Gagal memperbarui produk' });
  }
});

const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== 'production') {
  server.listen(PORT, () => console.log(`Backend berjalan di port ${PORT}`));
}

module.exports = app;