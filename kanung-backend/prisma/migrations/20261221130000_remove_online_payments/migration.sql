-- Orders come first on purpose: if any order still used eSewa or Khalti, this fails before anything is dropped.
-- AlterTable
ALTER TABLE `orders` MODIFY `paymentMethod` ENUM('COD', 'BANK_TRANSFER', 'CASH', 'CARD', 'WALLET') NOT NULL;

-- AlterTable
ALTER TABLE `alerts` MODIFY `kind` ENUM('ORDER_PLACED', 'PROOF_SENT', 'PAYMENT_APPROVED', 'PAYMENT_REJECTED', 'COD_PAID', 'POS_SALE') NOT NULL;

-- DropTable (its foreign key and indexes go with it)
DROP TABLE `onlinepayments`;
