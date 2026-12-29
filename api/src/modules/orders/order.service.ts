import { OrderChannel, PrismaClient, SaleUnit } from '@prisma/client';

const prisma = new PrismaClient();
const GST_RATE = 0.05; // Flat 5% GST confirmed by Moumita

export interface OrderItemInput {
  itemId: string;
  saleUnit: SaleUnit;
  quantity: number; // pieces (for PIECE) or manual kg (for KG)
}

export interface CreateOrderInput {
  companyId: string;
  outletId: string;
  channel: OrderChannel;
  isFestivalOrder: boolean;
  collectionSlotId?: string;
  items: OrderItemInput[];
}

export async function createOrderWithServerTotals(input: CreateOrderInput) {
  // 1. Validate festival-only collection slot rule
  if (!input.isFestivalOrder && input.collectionSlotId) {
    throw new Error('Collection slots are allowed on festival days only.');
  }
  if (input.isFestivalOrder && !input.collectionSlotId) {
    throw new Error('Festival orders require a 2-hour collection slot (8 AM - 10 PM).');
  }

  let subtotal = 0;
  const computedItems: {
    itemId: string;
    saleUnit: SaleUnit;
    quantity: number;
    weightKg: number;
    unitRate: number;
    lineTotal: number;
  }[] = [];

  for (const line of input.items) {
    // 2. Fetch menu item scoped to company
    const item = await prisma.menuItem.findFirst({
      where: { id: line.itemId, companyId: input.companyId },
    });
    if (!item) {
      throw new Error(`Menu item not found: ${line.itemId}`);
    }

    // 3. Look up separate rate per outlet and sale unit (never trust client price)
    const rateRow = await prisma.outletItemRate.findUnique({
      where: {
        outletId_itemId_saleUnit: {
          outletId: input.outletId,
          itemId: line.itemId,
          saleUnit: line.saleUnit,
        },
      },
    });
    if (!rateRow) {
      throw new Error(`No ${line.saleUnit} rate configured for item ${item.code} at this outlet.`);
    }

    const unitRate = Number(rateRow.rate);
    let weightKg = 0;

    if (line.saleUnit === SaleUnit.KG) {
      weightKg = line.quantity; // manually typed weight in kg
    } else {
      // Assumption #13: Reject piece-to-kg conversion if avgWeightGrams is missing
      if (!item.avgWeightGrams) {
        throw new Error(
          `Item ${item.code} has no confirmed average weight for piece-to-kg conversion.`
        );
      }
      weightKg = (line.quantity * item.avgWeightGrams) / 1000;
    }

    const lineTotal = Number((line.quantity * unitRate).toFixed(2));
    subtotal += lineTotal;

    computedItems.push({
      itemId: line.itemId,
      saleUnit: line.saleUnit,
      quantity: line.quantity,
      weightKg: Number(weightKg.toFixed(3)),
      unitRate,
      lineTotal,
    });
  }

  subtotal = Number(subtotal.toFixed(2));
  const gstAmount = Number((subtotal * GST_RATE).toFixed(2));
  const totalAmount = Number((subtotal + gstAmount).toFixed(2));

  return prisma.order.create({
    data: {
      companyId: input.companyId,
      outletId: input.outletId,
      channel: input.channel,
      isFestivalOrder: input.isFestivalOrder,
      collectionSlotId: input.collectionSlotId ?? null,
      subtotal,
      gstAmount,
      totalAmount,
      items: { create: computedItems },
    },
    include: { items: true },
  });
}