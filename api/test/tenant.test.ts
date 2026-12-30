import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { getOutletForCompany, canPerformAction } from '../src/modules/orgs/outlet.service.ts';

const prisma = new PrismaClient();

async function run() {
  // Create two separate companies
  const companyA = await prisma.company.create({ data: { name: 'Mishti Ghar' } });
  const companyB = await prisma.company.create({ data: { name: 'Other Sweets' } });

  const outletA = await prisma.outlet.create({
    data: { name: 'Gariahat', companyId: companyA.id },
  });

  // 1. Company A can see its own outlet
  const foundOwn = await getOutletForCompany(companyA.id, outletA.id);
  assert.ok(foundOwn, 'Company A should find its own outlet');

  // 2. Company B gets null ("not found") for Company A's outlet
  const foundOther = await getOutletForCompany(companyB.id, outletA.id);
  assert.equal(foundOther, null, 'Company B must not see Company A outlet');

  // 3. Role checks
  assert.equal(canPerformAction('MANAGER', 'CANCEL_POST_CUTOFF'), true);
  assert.equal(canPerformAction('CASHIER', 'CANCEL_POST_CUTOFF'), false);

  // Clean up test rows
  await prisma.company.deleteMany({
    where: { id: { in: [companyA.id, companyB.id] } },
  });

  console.log('PASS: Multi-tenant isolation and role tests succeeded.');
  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});