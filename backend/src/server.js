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

// Izinkan akses dari domain frontend manapun
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
}));
app.use(express.json());

// Konfigurasi Socket.io (untuk mode non-serverless / lokal)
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

// Rute Cek Status Server Utama (Root)
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    service: 'AetherTopUp Backend API',
    timestamp: new Date().toISOString()
  });
});

// Rute Publik Pembeli
app.get('/api/games', gameController.getGames);
app.post('/api/check-uid', gameController.checkUid);
app.post('/api/orders', orderController.createOrder);
app.get('/api/orders/:invoice', orderController.getOrderByInvoice);

// Webhook Pembayaran Otomatis (Simulasi / Gateway)
if (orderController.handlePaymentWebhook) {
  app.post('/api/webhook/payment', orderController.handlePaymentWebhook);
}

// Middleware Proteksi Khusus Admin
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

// Jalankan server lokal hanya saat bukan di environment serverless Vercel
const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== 'production') {
  server.listen(PORT, () => console.log(`Backend berjalan di port ${PORT}`));
}

module.exports = app;