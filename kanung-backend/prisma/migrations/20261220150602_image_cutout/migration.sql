-- AlterTable
ALTER TABLE `productimages` ADD COLUMN `color` VARCHAR(7) NULL,
    ADD COLUMN `cutoutUrl` VARCHAR(191) NULL,
    ADD COLUMN `useCutout` BOOLEAN NOT NULL DEFAULT true;
