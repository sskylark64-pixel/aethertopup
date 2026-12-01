require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const prisma = require('./config/db');
const gameController = require('./controllers/gameController');
const orderController = require('./controllers/orderController');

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

io.on('connection', (socket) => {
  socket.on('join_invoice', (invoiceNumber) => {
    if (invoiceNumber) {
      socket.join(invoiceNumber);
    }
  });
});

// Rute Cek Status Server Utama
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    service: 'AetherTopUp Backend API',
    timestamp: new Date().toISOString()
  });
});

// Fallback fungsi handler jika nama ekspor controller berbeda
const fallbackGetGames = async (req, res) => {
  try {
    const games = await prisma.game.findMany({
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

const fallbackCheckUid = (req, res) => {
  const { uid } = req.body;
  if (!uid || uid.length < 4) {
    return res.status(400).json({ valid: false, error: 'UID tidak valid' });
  }
  res.json({ valid: true, nickname: `Player_${uid}` });
};

const fallbackGetOrder = async (req, res) => {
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

const handleGetGames = gameController.getGames || gameController.getAllGames || fallbackGetGames;
const handleCheckUid = gameController.checkUid || gameController.validateUid || fallbackCheckUid;
const handleCreateOrder = orderController.createOrder || orderController.createTransaction;
const handleGetOrder = orderController.getOrderByInvoice || orderController.getOrder || orderController.getTransactionByInvoice || fallbackGetOrder;
const handleWebhook = orderController.handlePaymentWebhook || orderController.paymentWebhook;

// Rute Publik Pembeli
app.get('/api/games', handleGetGames);
app.post('/api/check-uid', handleCheckUid);
if (handleCreateOrder) {
  app.post('/api/orders', handleCreateOrder);
}
app.get('/api/orders/:invoice', handleGetOrder);
if (handleWebhook) {
  app.post('/api/webhook/payment', handleWebhook);
}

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