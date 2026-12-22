import type { PrismaClient } from "@prisma/client";

// Deletes every record, children before parents. Used by the seed and the database tests.
export async function clearDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.sale.deleteMany(); // its links to products and categories go with it
  await prisma.discountCode.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.paymentProof.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.stockReservation.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.photoPrint.deleteMany();
  await prisma.variant.deleteMany();
  await prisma.product.deleteMany();
  // A parent cannot go while it has subcategories, so remove leaves first, level by level.
  while ((await prisma.category.deleteMany({ where: { children: { none: {} } } })).count > 0);
  await prisma.user.deleteMany();
  await prisma.theme.deleteMany();
  await prisma.siteSettings.deleteMany();
}
