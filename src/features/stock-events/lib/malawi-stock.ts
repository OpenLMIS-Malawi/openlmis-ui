export function isMalawiCounterpartyCommentName(name: string | null | undefined): boolean {
  return name === 'Private' || name === 'Other';
}
