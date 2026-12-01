require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const orderController = require('./controllers/orderController');
const gameController = require('./controllers/gameController');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || '*' }
});

// Simpan instance io agar bisa diakses dari controller/webhook
app.set('io', io);

app.use(cors());
app.use(express.json());

// Rate limiter untuk mencegah spam transaksi & cek UID
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 menit
  max: 60,
  message: { error: 'Terlalu banyak permintaan, coba lagi sebentar.' }
});
app.use('/api/', apiLimiter);

// Koneksi WebSocket per Invoice
io.on('connection', (socket) => {
  socket.on('join_invoice', (invoiceNumber) => {
    socket.join(invoiceNumber);
  });
});

// Routes
app.get('/api/games', gameController.getAllGames);
app.post('/api/check-uid', gameController.checkPlayerUid);
app.post('/api/orders', orderController.createOrder);
app.get('/api/orders/:invoiceNumber', orderController.getOrderByInvoice);

// Webhook dari Payment Gateway & Provider Top-Up
app.post('/api/webhooks/payment', orderController.handlePaymentWebhook);
app.post('/api/webhooks/provider', orderController.handleProviderWebhook);

const prisma = require('./config/db');

// Middleware proteksi khusus Admin
const checkAdmin = (req, res, next) => {
  const key = req.headers['x-admin-key'];
  if (!key || key !== process.env.ADMIN_SECRET_KEY) {
    return res.status(401).json({ error: 'Akses ditolak: Kunci Admin salah' });
  }
  next();
};

// Ambil semua transaksi & produk untuk Dashboard Admin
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
    res.status(500).json({ error: 'Gagal memuat data admin' });
  }
});

// Update harga jual produk dari Dashboard Admin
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
    res.status(500).json({ error: 'Gagal memperbarui produk' });
  }
});

const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== 'production') {
  server.listen(PORT, () => console.log(`Backend berjalan di port ${PORT}`));
}
module.exports = app;
module.exports = app;