import { PrismaClient, StaffRole } from '@prisma/client';

const prisma = new PrismaClient();

export async function getOutletForCompany(companyId: string, outletId: string) {
  return prisma.outlet.findFirst({
    where: {
      id: outletId,
      companyId, // strictly scopes query to the caller's company
    },
  });
}

export function canPerformAction(
  role: StaffRole,
  action: 'CANCEL_POST_CUTOFF' | 'CREATE_ORDER' | 'MANAGE_MENU'
) {
  const permissions: Record<StaffRole, string[]> = {
    OWNER: ['CANCEL_POST_CUTOFF', 'CREATE_ORDER', 'MANAGE_MENU'],
    MANAGER: ['CANCEL_POST_CUTOFF', 'CREATE_ORDER', 'MANAGE_MENU'],
    CASHIER: ['CREATE_ORDER'],
    CAPTAIN: ['CREATE_ORDER'],
    KITCHEN: [],
  };
  return permissions[role].includes(action);
}