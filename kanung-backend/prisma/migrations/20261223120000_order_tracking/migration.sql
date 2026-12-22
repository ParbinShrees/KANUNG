-- AlterTable: when each order step happened (step 17). Empty on older orders.
ALTER TABLE `orders` ADD COLUMN `confirmedAt` DATETIME(3) NULL,
    ADD COLUMN `packedAt` DATETIME(3) NULL,
    ADD COLUMN `shippedAt` DATETIME(3) NULL,
    ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `cancelledAt` DATETIME(3) NULL;
