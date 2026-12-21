/**
 * NatCash (Natcom) - mobile money haïtien.
 * L'API marchand de Natcom n'est pas intégrée tant que les identifiants
 * et la documentation marchande ne sont pas obtenus.
 */
export function natcashConfigured(): boolean {
  return Boolean(
    process.env.NATCASH_MERCHANT_ID && process.env.NATCASH_API_KEY,
  );
}

export async function createNatCashPayment(): Promise<{ url: string }> {
  throw new Error(
    "NatCash checkout is not available yet: a Natcom merchant account and API access are required. Contact Natcom to enable your merchant account.",
  );
}
