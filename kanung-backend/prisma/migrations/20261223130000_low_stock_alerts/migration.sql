-- AlterTable: low-stock emails (step 18). Empty = this item may be alerted again.
ALTER TABLE `variants` ADD COLUMN `lowStockAlertedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `sitesettings` ADD COLUMN `lowStockEmailsOn` BOOLEAN NOT NULL DEFAULT true;
