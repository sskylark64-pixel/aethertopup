const prisma = require('../config/db');
const topupService = require('../services/topupService');

// Ambil semua game dan produk aktif
exports.getAllGames = async (req, res) => {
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
    res.status(500).json({ error: 'Gagal memuat katalog game' });
  }
};

// Cek Nickname UID ke Provider
exports.checkPlayerUid = async (req, res) => {
  try {
    const { gameId, uid, server } = req.body;
    if (!uid || !server) {
      return res.status(400).json({ error: 'UID dan Server wajib diisi' });
    }

    const result = await topupService.validateNickname({ gameId, uid, server });
    if (!result.valid) {
      return res.status(404).json({ error: 'Akun tidak ditemukan' });
    }

    res.json({ success: true, nickname: result.nickname });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memvalidasi akun' });
  }
};