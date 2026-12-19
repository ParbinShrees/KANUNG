-- AlterTable
ALTER TABLE `sitesettings` ADD COLUMN `alertEmails` VARCHAR(500) NULL,
    ADD COLUMN `saleEmailsOn` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `alertsSeenAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `alerts` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('ORDER_PLACED', 'PROOF_SENT', 'PAYMENT_APPROVED', 'PAYMENT_REJECTED', 'COD_PAID', 'POS_SALE') NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `alerts_createdAt_idx`(`createdAt`),
    INDEX `alerts_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `alerts` ADD CONSTRAINT `alerts_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
