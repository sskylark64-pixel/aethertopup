const axios = require('axios');

const MIDTRANS_BASE_URL =
  process.env.MIDTRANS_IS_PRODUCTION === 'true'
    ? 'https://api.midtrans.com/v2'
    : 'https://api.sandbox.midtrans.com/v2';

// Membuat tagihan pembayaran (QRIS / Virtual Account / E-Wallet)
exports.createCharge = async ({ invoiceNumber, amount, method }) => {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;

  // Jika API key masih placeholder, kembalikan data simulasi agar server tetap berjalan
  if (!serverKey || serverKey.includes('XXXX')) {
    return {
      reference: `SIM-PAY-${Date.now()}`,
      qrOrVaNumber:
        method === 'BCA_VA'
          ? '8801081234567890'
          : `00020101021226580016ID.CO.SHOPEE.WWW01189360091800000000005204549953033605802ID5911AETHERTOPUP6007JAKARTA6304ABCD`
    };
  }

  const authHeader = Buffer.from(`${serverKey}:`).toString('base64');

  let payload = {
    transaction_details: {
      order_id: invoiceNumber,
      gross_amount: amount
    }
  };

  if (method === 'QRIS') {
    payload.payment_type = 'qris';
    payload.qris = { acquirer: 'gopay' };
  } else if (method === 'BCA_VA') {
    payload.payment_type = 'bank_transfer';
    payload.bank_transfer = { bank: 'bca' };
  } else {
    payload.payment_type = 'gopay';
  }

  const response = await axios.post(`${MIDTRANS_BASE_URL}/charge`, payload, {
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${authHeader}`
    }
  });

  const data = response.data;
  const vaNumber = data.va_numbers?.[0]?.va_number;
  const qrAction = data.actions?.find((a) => a.name === 'generate-qr-code')?.url;

  return {
    reference: data.transaction_id,
    qrOrVaNumber: vaNumber || qrAction || data.qr_string
  };
};