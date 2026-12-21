-- AlterTable
ALTER TABLE `alerts` MODIFY `kind` ENUM('ORDER_PLACED', 'PROOF_SENT', 'PAYMENT_APPROVED', 'PAYMENT_REJECTED', 'COD_PAID', 'POS_SALE', 'ONLINE_PAID', 'PAYMENT_PROBLEM') NOT NULL;

-- AlterTable
ALTER TABLE `orders` MODIFY `paymentMethod` ENUM('COD', 'BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'ESEWA', 'KHALTI') NOT NULL;

-- CreateTable
CREATE TABLE `onlinepayments` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `provider` ENUM('COD', 'BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'ESEWA', 'KHALTI') NOT NULL,
    `amount` INTEGER NOT NULL,
    `pidx` VARCHAR(191) NULL,
    `transactionId` VARCHAR(191) NULL,
    `status` ENUM('STARTED', 'PAID', 'FAILED', 'REVIEW') NOT NULL DEFAULT 'STARTED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `onlinepayments_pidx_key`(`pidx`),
    INDEX `onlinepayments_orderId_idx`(`orderId`),
    INDEX `onlinepayments_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `onlinepayments` ADD CONSTRAINT `onlinepayments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
