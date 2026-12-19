-- AlterTable
ALTER TABLE `sitesettings` ADD COLUMN `dailySummaryOn` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `dailySummarySent` VARCHAR(10) NULL,
    ADD COLUMN `dailySummaryTime` VARCHAR(5) NOT NULL DEFAULT '20:00';
