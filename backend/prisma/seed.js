const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const gamesData = [
    {
      id: 'hsr',
      name: 'Honkai: Star Rail',
      code: 'HSR',
      servers: ['Asia', 'America', 'Europe', 'TW, HK, MO'],
      products: [
        { skuCode: 'HSR-PASS', name: 'Express Supply Pass', category: 'membership', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'HSR-60', name: '60 Oneiric Shard', category: 'topup', basePrice: 13500, sellingPrice: 15000 },
        { skuCode: 'HSR-300', name: '300 + 30 Oneiric Shard', category: 'topup', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'HSR-980', name: '980 + 110 Oneiric Shard', category: 'topup', basePrice: 218000, sellingPrice: 239000 }
      ]
    },
    {
      id: 'zzz',
      name: 'Zenless Zone Zero',
      code: 'ZZZ',
      servers: ['Asia', 'America', 'Europe', 'TW, HK, MO'],
      products: [
        { skuCode: 'ZZZ-PASS', name: 'Inter-Knot Membership', category: 'membership', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'ZZZ-60', name: '60 Monochrome', category: 'topup', basePrice: 13500, sellingPrice: 15000 },
        { skuCode: 'ZZZ-300', name: '300 + 30 Monochrome', category: 'topup', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'ZZZ-980', name: '980 + 110 Monochrome', category: 'topup', basePrice: 218000, sellingPrice: 239000 }
      ]
    },
    {
      id: 'wuwa',
      name: 'Wuthering Waves',
      code: 'WUWA',
      servers: ['SEA', 'Asia', 'America', 'Europe', 'HMT'],
      products: [
        { skuCode: 'WUWA-PASS', name: 'Lunite Subscription', category: 'membership', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'WUWA-60', name: '60 Lunite', category: 'topup', basePrice: 13500, sellingPrice: 15000 },
        { skuCode: 'WUWA-300', name: '300 + 30 Lunite', category: 'topup', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'WUWA-980', name: '980 + 110 Lunite', category: 'topup', basePrice: 218000, sellingPrice: 239000 }
      ]
    },
    {
      id: 'genshin',
      name: 'Genshin Impact',
      code: 'GENSHIN',
      servers: ['Asia', 'America', 'Europe', 'TW, HK, MO'],
      products: [
        { skuCode: 'GI-WELKIN', name: 'Blessing of the Welkin Moon', category: 'membership', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'GI-60', name: '60 Genesis Crystal', category: 'topup', basePrice: 13500, sellingPrice: 15000 },
        { skuCode: 'GI-300', name: '300 + 30 Genesis Crystal', category: 'topup', basePrice: 68000, sellingPrice: 75000 },
        { skuCode: 'GI-980', name: '980 + 110 Genesis Crystal', category: 'topup', basePrice: 218000, sellingPrice: 239000 }
      ]
    }
  ];

  for (const g of gamesData) {
    const { products, ...gameInfo } = g;
    await prisma.game.upsert({
      where: { id: gameInfo.id },
      update: gameInfo,
      create: gameInfo
    });

    for (const p of products) {
      await prisma.product.upsert({
        where: { skuCode: p.skuCode },
        update: { ...p, gameId: gameInfo.id },
        create: { ...p, gameId: gameInfo.id }
      });
    }
  }
  console.log('Data 4 game dan produk berhasil diisi ke database.');
}

main()
  .catch((e) => console.error(e))
  .finally(() => prisma.$disconnect());