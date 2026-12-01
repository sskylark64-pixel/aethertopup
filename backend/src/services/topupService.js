const axios = require('axios');
const crypto = require('crypto');

// 1. Validasi UID & Cek Nickname Otomatis
exports.validateNickname = async ({ gameId, uid, server }) => {
  const merchantId = process.env.APIGAMES_MERCHANT_ID;
  const secretKey = process.env.APIGAMES_SECRET_KEY;

  // Mode simulasi lokal jika kredensial provider belum diisi
  if (!merchantId || merchantId.includes('XXXX')) {
    const mockPrefix = {
      hsr: 'Trailblazer',
      zzz: 'Proxy',
      wuwa: 'Rover',
      genshin: 'Traveler'
    };
    return {
      valid: true,
      nickname: `${mockPrefix[gameId] || 'Player'}_${uid.slice(-4)} (${server})`
    };
  }

  // Integrasi nyata ke endpoint cek akun Apigames
  const signature = crypto
    .createHash('md5')
    .update(`${merchantId}${secretKey}`)
    .digest('hex');

  const gameCodeMap = {
    hsr: 'honkaistarrail',
    zzz: 'zenlesszonezero',
    wuwa: 'wutheringwaves',
    genshin: 'genshin'
  };

  const url = `https://v1.apigames.id/merchant/${merchantId}/cek-username/${gameCodeMap[gameId]}?user_id=${uid}&zone_id=${encodeURIComponent(server)}&signature=${signature}`;
  const response = await axios.get(url);

  if (response.data?.data?.is_valid) {
    return {
      valid: true,
      nickname: response.data.data.username
    };
  }

  return { valid: false, nickname: null };
};

// 2. Kirim Perintah Top-Up Otomatis ke Digiflazz
exports.sendTopupOrder = async ({ refId, skuCode, customerNo }) => {
  const username = process.env.DIGIFLAZZ_USERNAME;
  const apiKey = process.env.DIGIFLAZZ_API_KEY;

  // Mode simulasi jika kredensial Digiflazz belum diisi
  if (!username || username.includes('username_digiflazz')) {
    console.log(`[SIMULASI PROVIDER] Mengirim SKU ${skuCode} ke ${customerNo} (Ref: ${refId})`);
    return {
      status: 'Pending',
      rc: '03',
      sn: ''
    };
  }

  // Signature wajib Digiflazz: md5(username + apiKey + ref_id)
  const sign = crypto
    .createHash('md5')
    .update(`${username}${apiKey}${refId}`)
    .digest('hex');

  const response = await axios.post('https://api.digiflazz.com/v1/transaction', {
    username,
    buyer_sku_code: skuCode,
    customer_no: customerNo,
    ref_id: refId,
    sign
  });

  return response.data.data;
};