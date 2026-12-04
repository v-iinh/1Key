/** The encrypted vault exactly as Firestore stores it (plus the save counter). */
export interface VaultDoc {
  salt: string;
  iv: string;
  data: string;
  iter: number;
  version: number;
}

/** Picks the vault fields out of a Firestore document (which also has updatedAt). */
export function toVaultDoc(data: Partial<VaultDoc> | undefined, defaultIterations: number): VaultDoc | null {
  if (!data?.salt || !data.iv || !data.data) return null;
  return { salt: data.salt, iv: data.iv, data: data.data, iter: data.iter || defaultIterations, version: data.version || 0 };
}
