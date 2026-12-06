// Management authority is separate from permissions and display priority.
// Custom roles have employee authority until explicitly added to this policy.
export const DEFAULT_ROLE_LEVEL = 20;
export const ROLE_MANAGEMENT_LEVEL: Readonly<Record<string, number>> = {
  ADMIN: 60,
  WH_MANAGER: 50,
  SUPERVISOR: 40,
  INV_CONTROLLER: 30,
  INVENTORY_AUDITOR: 30,
  RECEIVER: 20,
  PICKER: 20,
  STAFF: 20,
  VIEWER: 10,
};

export const getRoleManagementLevel = (code: string): number =>
  Object.prototype.hasOwnProperty.call(ROLE_MANAGEMENT_LEVEL, code)
    ? ROLE_MANAGEMENT_LEVEL[code]
    : DEFAULT_ROLE_LEVEL;
