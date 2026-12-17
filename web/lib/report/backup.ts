// Full export of the user's data as JSON. Rows keep the database column names
// (snake_case) so a restore can insert them back as they are; only user_id is
// dropped, since a restore belongs to whoever is signed in.

export const BACKUP_FORMAT = "hours-commander-backup"
/**
 * 2 added remunerationPeriods; the pay values inside settings are no longer the ones in use.
 * 3 added vacationPeriods.
 */
export const BACKUP_VERSION = 3

type Row = Record<string, unknown>

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  exportedAt: string
  settings: Row | null
  remunerationPeriods: Row[]
  vacationPeriods: Row[]
  workDays: Row[]
  punches: Row[]
}

function withoutOwner(row: Row): Row {
  const copy = { ...row }
  delete copy.user_id
  return copy
}

export function buildBackup(
  {
    settings,
    remunerationPeriods,
    vacationPeriods,
    workDays,
    punches,
  }: {
    settings: Row | null
    remunerationPeriods: Row[]
    vacationPeriods: Row[]
    workDays: Row[]
    punches: Row[]
  },
  exportedAt: Date,
): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    settings: settings && withoutOwner(settings),
    remunerationPeriods: remunerationPeriods.map(withoutOwner),
    vacationPeriods: vacationPeriods.map(withoutOwner),
    workDays: workDays.map(withoutOwner),
    punches: punches.map(withoutOwner),
  }
}
