const USABLE_EQUIPMENT_STATUSES = new Set(['aktif', 'karantina', 'dipinjam']);

export function canUseEquipmentStatus(status) {
  return typeof status === 'string'
    && USABLE_EQUIPMENT_STATUSES.has(status.trim().toLowerCase());
}
