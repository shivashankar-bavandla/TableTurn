import { PrismaClient, SaleUnit, StaffRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Create Mishti Ghar company
  const company = await prisma.company.create({
    data: { name: 'Mishti Ghar Sweets Pvt. Ltd.' },
  });

  // 2. Create a sample outlet and kitchen stations
  const outlet = await prisma.outlet.create({
    data: {
      companyId: company.id,
      name: 'Gariahat Main',
      address: 'Kolkata',
    },
  });

  const sweetStation = await prisma.station.create({
    data: { companyId: company.id, outletId: outlet.id, name: 'Sweets Counter' },
  });

  // 3. Create Manager & Cashier roles
  await prisma.staff.createMany({
    data: [
      {
        companyId: company.id,
        outletId: outlet.id,
        name: 'Moumita Ghosh',
        email: 'moumita@mishtighar.example.com',
        role: StaffRole.MANAGER,
      },
      {
        companyId: company.id,
        outletId: outlet.id,
        name: 'Counter Cashier',
        email: 'cashier@mishtighar.example.com',
        role: StaffRole.CASHIER,
      },
    ],
    skipDuplicates: true,
  });

  // 4. Create the 5 signature sweets with Subrata Das's exact average weights (flat 5% GST)
  const sweets = [
    { code: 'MG-ROS-001', name: 'Rosogolla', avgWeightGrams: 40, kgRate: 400, pieceRate: 18 },
    { code: 'MG-RAJ-002', name: 'Rajbhog', avgWeightGrams: 60, kgRate: 500, pieceRate: 32 },
    { code: 'MG-CHO-003', name: 'Chomchom', avgWeightGrams: 50, kgRate: 450, pieceRate: 25 },
    { code: 'MG-LAN-004', name: 'Langcha', avgWeightGrams: 45, kgRate: 420, pieceRate: 20 },
    { code: 'MG-JOL-005', name: 'Jolbhora', avgWeightGrams: 70, kgRate: 550, pieceRate: 40 },
  ];

  for (const s of sweets) {
    const item = await prisma.menuItem.upsert({
      where: { code: s.code },
      update: { isThaliEligible: true },
      create: {
        companyId: company.id,
        code: s.code,
        name: s.name,
        category: 'SWEET',
        gstPercent: 5.0,
        avgWeightGrams: s.avgWeightGrams,
        isThaliEligible: true,
        stationId: sweetStation.id,
      },
    });

    // Separate rate per sale unit (KG and PIECE) per outlet
    await prisma.outletItemRate.createMany({
      data: [
        { companyId: company.id, outletId: outlet.id, itemId: item.id, saleUnit: SaleUnit.KG, rate: s.kgRate },
        { companyId: company.id, outletId: outlet.id, itemId: item.id, saleUnit: SaleUnit.PIECE, rate: s.pieceRate },
      ],
      skipDuplicates: true,
    });
  }

  // 4b. CR-02: Jamai Sasthi Custom Thali (any 8 sweets for flat Rs 650 incl. 5% GST)
  const thaliItem = await prisma.menuItem.upsert({
    where: { code: 'THALI-JS-08' },
    update: {},
    create: {
      companyId: company.id,
      code: 'THALI-JS-08',
      name: 'Jamai Sasthi Custom Thali (8 Sweets)',
      category: 'THALI',
      gstPercent: 5.0,
      isSeasonal: true,
      isThaliEligible: false,
      stationId: sweetStation.id,
    },
  });

  await prisma.outletItemRate.createMany({
    data: [
      {
        companyId: company.id,
        outletId: outlet.id,
        itemId: thaliItem.id,
        saleUnit: SaleUnit.THALI,
        rate: 650.0,
      },
    ],
    skipDuplicates: true,
  });

  // 5. Festival-only 2-hour collection slots (8 AM to 10 PM)
  const slots = [
    { label: '8–10 am', startHour: 8, endHour: 10 },
    { label: '10 am–12 pm', startHour: 10, endHour: 12 },
    { label: '12–2 pm', startHour: 12, endHour: 14 },
    { label: '2–4 pm', startHour: 14, endHour: 16 },
    { label: '4–6 pm', startHour: 16, endHour: 18 },
    { label: '6–8 pm', startHour: 18, endHour: 20 },
    { label: '8–10 pm', startHour: 20, endHour: 22 },
  ];

  await prisma.collectionSlot.createMany({
    data: slots.map((slot) => ({
      companyId: company.id,
      label: slot.label,
      startHour: slot.startHour,
      endHour: slot.endHour,
      festivalOnly: true,
    })),
  });

  console.log('PASS: Seeded Mishti Ghar menu, dual-unit rates, Jamai Sasthi thali, and festival collection slots.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });