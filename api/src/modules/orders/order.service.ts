import { OrderChannel, PrismaClient, SaleUnit } from '@prisma/client';

const prisma = new PrismaClient();
const GST_RATE = 0.05; // Flat 5% GST confirmed by Moumita
const THALI_REQUIRED_SWEETS = 8;

export interface ThaliSweetSelection {
  itemId: string;
  quantity: number;
}

export interface OrderItemInput {
  itemId: string;
  saleUnit: SaleUnit;
  quantity: number; // pieces (for PIECE), manual kg (for KG), or thali count (for THALI)
  thaliSelections?: ThaliSweetSelection[]; // required when saleUnit === SaleUnit.THALI
}

export interface CreateOrderInput {
  companyId: string;
  outletId: string;
  channel: OrderChannel;
  isFestivalOrder: boolean;
  collectionSlotId?: string;
  items: OrderItemInput[];
}

interface ComputedThaliChild {
  itemId: string;
  quantity: number;
  weightKg: number;
}

interface ComputedOrderLine {
  itemId: string;
  saleUnit: SaleUnit;
  quantity: number;
  weightKg: number;
  unitRate: number;
  lineTotal: number;
  isThali: boolean;
  gstInclusive: boolean;
  thaliChildren?: ComputedThaliChild[];
}

export async function createOrderWithServerTotals(input: CreateOrderInput) {
  // 1. Validate festival-only collection slot rule
  if (!input.isFestivalOrder && input.collectionSlotId) {
    throw new Error('Collection slots are allowed on festival days only.');
  }
  if (input.isFestivalOrder && !input.collectionSlotId) {
    throw new Error('Festival orders require a 2-hour collection slot (8 AM - 10 PM).');
  }

  let subtotal = 0; // Taxable value (excludes GST)
  let gstAmount = 0; // Total 5% GST
  const computedItems: ComputedOrderLine[] = [];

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

    // 4. CR-02: Handle Jamai Sasthi Custom Thali (any 8 sweets, flat Rs 650 incl. 5% GST)
    if (line.saleUnit === SaleUnit.THALI) {
      const selections = line.thaliSelections ?? [];
      const totalSelectedCount = selections.reduce((sum, s) => sum + s.quantity, 0);

      if (selections.some((s) => s.quantity <= 0 || !Number.isInteger(s.quantity))) {
        throw new Error('Each thali sweet selection must be a positive whole number.');
      }
      if (totalSelectedCount !== THALI_REQUIRED_SWEETS) {
        throw new Error(
          `Custom thali requires exactly ${THALI_REQUIRED_SWEETS} sweets (got ${totalSelectedCount}).`
        );
      }

      let totalThaliWeightKg = 0;
      const thaliChildren: ComputedThaliChild[] = [];

      for (const sel of selections) {
        const sweet = await prisma.menuItem.findFirst({
          where: { id: sel.itemId, companyId: input.companyId },
        });
        if (!sweet) {
          throw new Error(`Thali sweet not found: ${sel.itemId}`);
        }
        if (!sweet.isThaliEligible) {
          throw new Error(`Item ${sweet.code} is not eligible for the Jamai Sasthi custom thali.`);
        }
        const childWeightKg = sweet.avgWeightGrams
          ? (sel.quantity * sweet.avgWeightGrams) / 1000
          : 0;
        totalThaliWeightKg += childWeightKg;

        thaliChildren.push({
          itemId: sweet.id,
          quantity: sel.quantity,
          weightKg: Number(childWeightKg.toFixed(3)),
        });
      }

      // Inclusive 5% GST back-calculation on Rs 650 * quantity
      const inclusiveTotal = Number((line.quantity * unitRate).toFixed(2));
      const lineBase = Number((inclusiveTotal / (1 + GST_RATE)).toFixed(2));
      const lineGst = Number((inclusiveTotal - lineBase).toFixed(2));

      subtotal += lineBase;
      gstAmount += lineGst;

      computedItems.push({
        itemId: line.itemId,
        saleUnit: SaleUnit.THALI,
        quantity: line.quantity,
        weightKg: Number((totalThaliWeightKg * line.quantity).toFixed(3)),
        unitRate,
        lineTotal: inclusiveTotal,
        isThali: true,
        gstInclusive: true,
        thaliChildren,
      });
      continue;
    }

    // 5. Standard KG / PIECE items (GST added on top)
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
    const lineGst = Number((lineTotal * GST_RATE).toFixed(2));

    subtotal += lineTotal;
    gstAmount += lineGst;

    computedItems.push({
      itemId: line.itemId,
      saleUnit: line.saleUnit,
      quantity: line.quantity,
      weightKg: Number(weightKg.toFixed(3)),
      unitRate,
      lineTotal,
      isThali: false,
      gstInclusive: false,
    });
  }

  subtotal = Number(subtotal.toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  const totalAmount = Number((subtotal + gstAmount).toFixed(2));

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        companyId: input.companyId,
        outletId: input.outletId,
        channel: input.channel,
        isFestivalOrder: input.isFestivalOrder,
        collectionSlotId: input.collectionSlotId ?? null,
        subtotal,
        gstAmount,
        totalAmount,
      },
    });

    for (const line of computedItems) {
      const parentItem = await tx.orderItem.create({
        data: {
          orderId: order.id,
          itemId: line.itemId,
          saleUnit: line.saleUnit,
          quantity: line.quantity,
          weightKg: line.weightKg,
          unitRate: line.unitRate,
          lineTotal: line.lineTotal,
          isThali: line.isThali,
          gstInclusive: line.gstInclusive,
        },
      });

      if (line.thaliChildren && line.thaliChildren.length > 0) {
        await tx.orderItem.createMany({
          data: line.thaliChildren.map((child) => ({
            orderId: order.id,
            itemId: child.itemId,
            saleUnit: SaleUnit.PIECE,
            quantity: child.quantity,
            weightKg: child.weightKg,
            unitRate: 0,
            lineTotal: 0,
            isThali: false,
            gstInclusive: true,
            thaliParentId: parentItem.id,
          })),
        });
      }
    }

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true },
    });
  });
}