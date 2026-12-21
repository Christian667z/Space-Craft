/**
 * MonCash (Digicel) - mobile money haïtien.
 * L'API réelle nécessite des identifiants marchand (client id / secret).
 * Les détails des endpoints doivent être confirmés avec la documentation Digicel.
 */
export type MonCashCheckoutInput = {
  transactionId: string;
  amountUsd: number;
};

export function moncashConfigured(): boolean {
  return Boolean(
    process.env.MONCASH_CLIENT_ID && process.env.MONCASH_CLIENT_SECRET,
  );
}

const SANDBOX_BASE = "https://sandbox.moncashbutton.digicelgroup.com/Api";
const PRODUCTION_BASE = "https://moncashbutton.digicelgroup.com/Api";

function baseUrl(): string {
  return process.env.MONCASH_MODE === "sandbox" ? SANDBOX_BASE : PRODUCTION_BASE;
}

async function moncashToken(): Promise<string> {
  const clientId = process.env.MONCASH_CLIENT_ID;
  const secret = process.env.MONCASH_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error("MonCash is not configured");
  const basic = Buffer.from(`${clientId}:${secret}`).toString("base64");
  const response = await fetch(`${baseUrl()}/oauth/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "read,write",
    }),
  });
  if (!response.ok) throw new Error(`MonCash auth error (${response.status})`);
  const data = (await response.json()) as { access_token: string };
  return data.access_token;
}

/** Crée un paiement MonCash et renvoie l'URL de redirection du bouton. */
export async function createMonCashPayment(
  input: MonCashCheckoutInput,
): Promise<{ url: string }> {
  if (!moncashConfigured()) throw new Error("MonCash is not configured");
  const rate = Number(process.env.MONCASH_HTG_RATE ?? "132");
  const amount = Math.max(1, Math.round(input.amountUsd * rate));
  const token = await moncashToken();
  const response = await fetch(`${baseUrl()}/v1/CreatePayment`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ amount, orderId: input.transactionId }),
  });
  if (!response.ok) throw new Error(`MonCash payment error (${response.status})`);
  const data = (await response.json()) as {
    payment_token?: { token?: string };
  };
  const paymentToken = data.payment_token?.token;
  if (!paymentToken) throw new Error("MonCash: missing payment token");
  const host = baseUrl().replace(/\/Api$/, "");
  return {
    url: `${host}/Moncash-middleware/Payment/Redirect?payment_token=${encodeURIComponent(paymentToken)}`,
  };
}

/**
 * Vérifie le statut d'un paiement MonCash (retour du bouton de paiement).
 * À confirmer avec la documentation Digicel : endpoint /v1/RetrieveOrderPayment.
 */
export async function retrieveMonCashPayment(
  orderId: string,
): Promise<{ paid: boolean; reference?: string }> {
  if (!moncashConfigured()) throw new Error("MonCash is not configured");
  const token = await moncashToken();
  const response = await fetch(`${baseUrl()}/v1/RetrieveOrderPayment`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ orderId }),
  });
  if (!response.ok) {
    throw new Error(`MonCash verification error (${response.status})`);
  }
  const data = (await response.json()) as {
    payment?: { reference?: string; transaction_id?: string };
  };
  const reference = data.payment?.reference ?? data.payment?.transaction_id;
  return { paid: Boolean(reference), reference };
}
