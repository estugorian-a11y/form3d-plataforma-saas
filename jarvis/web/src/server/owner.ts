const normalize = (value: string | null | undefined) => value?.trim().toLowerCase() ?? "";

/** La única regla de acceso: el correo del propietario, y verificado por Google. */
export function isOwner(email: string | null | undefined, verified: unknown, owner: string | null | undefined): boolean {
  return verified === true && normalize(owner) !== "" && normalize(email) === normalize(owner);
}
