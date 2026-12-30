-- CreateTable: invoice_terms
CREATE TABLE `invoice_terms` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `invoice_id` BIGINT UNSIGNED NOT NULL,
    `term_number` INTEGER NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `percentage` DECIMAL(5, 2) NULL,
    `amount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `paid_amount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `start_date` DATE NULL,
    `due_date` DATE NULL,
    `status` ENUM('unpaid', 'partial', 'paid') NOT NULL DEFAULT 'unpaid',
    `paid_at` TIMESTAMP(0) NULL,
    `notes` TEXT NULL,
    `created_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_it_invoice_id`(`invoice_id`),
    INDEX `idx_it_due_date`(`due_date`),
    UNIQUE INDEX `uk_invoice_term_number`(`invoice_id`, `term_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable: invoice_payments
ALTER TABLE `invoice_payments` ADD COLUMN `invoice_term_id` BIGINT UNSIGNED NULL;

-- CreateIndex
CREATE INDEX `idx_ip_term_id` ON `invoice_payments`(`invoice_term_id`);

-- AddForeignKey
ALTER TABLE `invoice_terms` ADD CONSTRAINT `fk_it_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `invoice_payments` ADD CONSTRAINT `fk_ip_term` FOREIGN KEY (`invoice_term_id`) REFERENCES `invoice_terms`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;