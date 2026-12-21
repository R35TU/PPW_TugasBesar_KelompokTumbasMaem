export enum Role {
  ADMIN = 'ADMIN',
  KONSULTAN = 'KONSULTAN',
  DINAS = 'DINAS',
}

export const ALL_ROLES = [Role.ADMIN, Role.KONSULTAN, Role.DINAS] as const;
