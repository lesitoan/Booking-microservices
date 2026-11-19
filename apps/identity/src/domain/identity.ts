export const accessTokenSeconds = 900;
export const sessionSeconds = 7 * 24 * 60 * 60;

export type User = {
  id: string;
  email: string;
  displayName: string;
  role: 'CUSTOMER' | 'ADMIN';
};
