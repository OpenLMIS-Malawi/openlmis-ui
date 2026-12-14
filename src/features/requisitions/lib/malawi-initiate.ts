const EMERGENCY_HOME_TYPES = new Set(['MentH', 'DHO', 'DHOp', 'CentH', 'CentHp']);

export const allowsEmergency = (homeType: string | undefined) =>
  homeType !== undefined && EMERGENCY_HOME_TYPES.has(homeType);
