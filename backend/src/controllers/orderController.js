const prisma = require('../config/db');
const crypto = require('crypto');
const paymentService = require('../services/paymentService');
const topupService = require('../services/topupService');

// 1. Membuat Pesanan Baru
exports.createOrder = async (req, res) => {
  try {
    const { productId, uid, server, nickname, paymentMethod } = req.body;

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product || !product.isActive) {
      return res.status(404).json({ error: 'Produk tidak tersedia' });
    }

    const fee = paymentMethod === 'QRIS' ? Math.ceil(product.sellingPrice * 0.007) : 2500;
    const totalAmount = product.sellingPrice + fee;
    const invoiceNumber = `INV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const paymentData = await paymentService.createCharge({
      invoiceNumber,
      amount: totalAmount,
      method: paymentMethod
    });

    const transaction = await prisma.transaction.create({
      data: {
        invoiceNumber,
        productId: product.id,
        targetUid: uid,
        targetServer: server,
        targetNickname: nickname,
        amount: product.sellingPrice,
        fee,
        totalAmount,
        paymentMethod,
        paymentRef: paymentData.reference,
        qrString: paymentData.qrOrVaNumber,
        status: 'PENDING'
      }
    });

    res.status(201).json({ success: true, data: transaction });
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat transaksi' });
  }
};

// 2. Mengambil Detail Pesanan Berdasarkan Invoice
exports.getOrderByInvoice = async (req, res) => {
  try {
    const { invoiceNumber } = req.params;
    const order = await prisma.transaction.findUnique({
      where: { invoiceNumber },
      include: { product: true }
    });
    if (!order) return res.status(404).json({ error: 'Invoice tidak ditemukan' });
    res.json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil data pesanan' });
  }
};

// 3. Webhook saat Pembayaran Diterima
exports.handlePaymentWebhook = async (req, res) => {
  const io = req.app.get('io');
  const { invoiceNumber, status, signature } = req.body;

  const expectedSig = crypto
    .createHmac('sha256', process.env.PAYMENT_SECRET_KEY)
    .update(`${invoiceNumber}${status}`)
    .digest('hex');

  if (signature !== expectedSig) {
    return res.status(403).json({ error: 'Invalid signature' });
  }

  if (status === 'PAID') {
    const trx = await prisma.transaction.update({
      where: { invoiceNumber },
      data: { status: 'PROCESSING' },
      include: { product: true }
    });

    io.to(invoiceNumber).emit('status_updated', { status: 'PROCESSING' });

    await topupService.sendTopupOrder({
      refId: trx.invoiceNumber,
      skuCode: trx.product.skuCode,
      customerNo: `${trx.targetUid}|${trx.targetServer}`
    });
  }

  res.status(200).json({ received: true });
};

// 4. Webhook saat Item Berhasil Dikirim
exports.handleProviderWebhook = async (req, res) => {
  const io = req.app.get('io');
  const { ref_id, status, sn } = req.body.data;

  const finalStatus = status === 'Sukses' ? 'SUCCESS' : 'FAILED';

  await prisma.transaction.update({
    where: { invoiceNumber: ref_id },
    data: { status: finalStatus, providerRef: sn }
  });

  io.to(ref_id).emit('status_updated', { status: finalStatus, serialNumber: sn });

  res.status(200).json({ received: true });
};