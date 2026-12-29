import { OrderChannel, PrismaClient, SaleUnit } from '@prisma/client';
import { createOrderWithServerTotals } from '../src/modules/orders/order.service';

const prisma = new PrismaClient();

async function run() {
  const company = await prisma.company.findFirstOrThrow({
    where: { name: 'Mishti Ghar Sweets Pvt. Ltd.' },
  });
  const outlet = await prisma.outlet.findFirstOrThrow({
    where: { companyId: company.id },
  });
  const rosogolla = await prisma.menuItem.findUniqueOrThrow({
    where: { code: 'MG-ROS-001' }, // 40 g/pc, ₹400/kg, ₹18/pc
  });
  const slot = await prisma.collectionSlot.findFirstOrThrow({
    where: { companyId: company.id },
  });

  // Test 1: Mixed KG + PIECE counter order
  // 0.5 kg * 400 = 200 | 10 pcs * 18 = 180 (0.400 kg) | Subtotal = 380 | GST 5% = 19 | Total = 399
  const order = await createOrderWithServerTotals({
    companyId: company.id,
    outletId: outlet.id,
    channel: OrderChannel.COUNTER,
    isFestivalOrder: false,
    items: [
      { itemId: rosogolla.id, saleUnit: SaleUnit.KG, quantity: 0.5 },
      { itemId: rosogolla.id, saleUnit: SaleUnit.PIECE, quantity: 10 },
    ],
  });

  if (Number(order.subtotal) !== 380 || Number(order.gstAmount) !== 19 || Number(order.totalAmount) !== 399) {
    throw new Error(`Total mismatch: got ${order.subtotal} + ${order.gstAmount} = ${order.totalAmount}`);
  }
  console.log('PASS: Server calculated mixed KG + PIECE total (380 + 19 GST = 399)');

  // Test 2: Normal day order with festival slot should fail
  let blocked = false;
  try {
    await createOrderWithServerTotals({
      companyId: company.id,
      outletId: outlet.id,
      channel: OrderChannel.TABLE_QR,
      isFestivalOrder: false,
      collectionSlotId: slot.id,
      items: [{ itemId: rosogolla.id, saleUnit: SaleUnit.PIECE, quantity: 2 }],
    });
  } catch {
    blocked = true;
  }
  if (!blocked) throw new Error('Expected normal-day order with collection slot to be rejected');
  console.log('PASS: Rejected collection slot on normal day order');
}

run()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });