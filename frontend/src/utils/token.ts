/** Parse the payload from a JWT token without signature verification. */
export function parseTokenPayload(token: string): { role: string; exp: number } {
  const payload = JSON.parse(atob(token.split('.')[1]));
  return { role: payload.role, exp: payload.exp };
}
