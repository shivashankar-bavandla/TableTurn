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
  const rajbhog = await prisma.menuItem.findUniqueOrThrow({
    where: { code: 'MG-RAJ-002' }, // 60 g/pc, ₹500/kg, ₹32/pc
  });
  const thaliItem = await prisma.menuItem.findUniqueOrThrow({
    where: { code: 'THALI-JS-08' }, // Jamai Sasthi Custom Thali, ₹650 incl. 5% GST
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

  // Test 3 (CR-02): Custom thali with 8 sweets (duplicates allowed) -> ₹650 inclusive of 5% GST
  // Expected: base = 619.05 | GST = 30.95 | Total = 650.00
  const thaliOrder = await createOrderWithServerTotals({
    companyId: company.id,
    outletId: outlet.id,
    channel: OrderChannel.COUNTER,
    isFestivalOrder: true,
    collectionSlotId: slot.id,
    items: [
      {
        itemId: thaliItem.id,
        saleUnit: SaleUnit.THALI,
        quantity: 1,
        thaliSelections: [
          { itemId: rosogolla.id, quantity: 3 },
          { itemId: rajbhog.id, quantity: 5 },
        ],
      },
    ],
  });

  if (
    Number(thaliOrder.subtotal) !== 619.05 ||
    Number(thaliOrder.gstAmount) !== 30.95 ||
    Number(thaliOrder.totalAmount) !== 650
  ) {
    throw new Error(
      `Thali GST mismatch: got ${thaliOrder.subtotal} + ${thaliOrder.gstAmount} = ${thaliOrder.totalAmount}`
    );
  }
  const childCount = thaliOrder.items.filter((i) => i.thaliParentId !== null).length;
  if (childCount !== 2) {
    throw new Error(`Expected 2 thali child rows (3 Rosogolla, 5 Rajbhog), got ${childCount}`);
  }
  console.log('PASS: Custom thali accepted 8 sweets with duplicates (619.05 + 30.95 GST = 650.00)');

  // Test 4 (CR-02): Custom thali with 7 sweets should fail
  let rejectedSeven = false;
  try {
    await createOrderWithServerTotals({
      companyId: company.id,
      outletId: outlet.id,
      channel: OrderChannel.COUNTER,
      isFestivalOrder: true,
      collectionSlotId: slot.id,
      items: [
        {
          itemId: thaliItem.id,
          saleUnit: SaleUnit.THALI,
          quantity: 1,
          thaliSelections: [
            { itemId: rosogolla.id, quantity: 3 },
            { itemId: rajbhog.id, quantity: 4 },
          ],
        },
      ],
    });
  } catch {
    rejectedSeven = true;
  }
  if (!rejectedSeven) throw new Error('Expected thali with 7 sweets to be rejected');
  console.log('PASS: Rejected custom thali with 7 sweets');

  // Test 5 (CR-02): Custom thali with 9 sweets should fail
  let rejectedNine = false;
  try {
    await createOrderWithServerTotals({
      companyId: company.id,
      outletId: outlet.id,
      channel: OrderChannel.COUNTER,
      isFestivalOrder: true,
      collectionSlotId: slot.id,
      items: [
        {
          itemId: thaliItem.id,
          saleUnit: SaleUnit.THALI,
          quantity: 1,
          thaliSelections: [
            { itemId: rosogolla.id, quantity: 4 },
            { itemId: rajbhog.id, quantity: 5 },
          ],
        },
      ],
    });
  } catch {
    rejectedNine = true;
  }
  if (!rejectedNine) throw new Error('Expected thali with 9 sweets to be rejected');
  console.log('PASS: Rejected custom thali with 9 sweets');
}

run()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });