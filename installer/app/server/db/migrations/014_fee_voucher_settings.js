export const id = '014_fee_voucher_settings';
export function up(db) {
    const columns = db.prepare('PRAGMA table_info(school_settings)').all();
    const hasJazzCashNumber = columns.some((column) => column.name === 'jazz_cash_number');
    if (!hasJazzCashNumber) {
        db.exec('ALTER TABLE school_settings ADD COLUMN jazz_cash_number TEXT');
    }
}
//# sourceMappingURL=014_fee_voucher_settings.js.map