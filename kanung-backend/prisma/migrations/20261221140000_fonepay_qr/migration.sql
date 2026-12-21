-- AlterTable
ALTER TABLE `orders` MODIFY `paymentMethod` ENUM('COD', 'BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'FONEPAY') NOT NULL;

-- AlterTable
ALTER TABLE `sitesettings` ADD COLUMN `fonepayQrUrl` VARCHAR(191) NULL;
