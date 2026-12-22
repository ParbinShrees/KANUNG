-- CreateTable: photo fingerprints for "Find by photo" (step 25).
CREATE TABLE `photoprints` (
    `url` VARCHAR(191) NOT NULL,
    `vector` VARCHAR(1100) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`url`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
