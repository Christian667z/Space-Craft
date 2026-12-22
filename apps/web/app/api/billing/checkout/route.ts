import { auth } from "@/auth";
import {
  PaymentError,
  startCheckout,
  type PaymentProvider,
} from "@/lib/billing";
import { isEmailVerified } from "@/lib/users";

const PROVIDERS: PaymentProvider[] = [
  "stripe",
  "moncash",
  "natcash",
  "simulation",
];

export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await isEmailVerified(owner))) {
    return Response.json(
      {
        error: "email_not_verified",
        message: "Confirm your email address before subscribing.",
      },
      { status: 403 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    planId?: string;
    provider?: PaymentProvider;
  } | null;
  if (!body?.planId || !body.provider || !PROVIDERS.includes(body.provider)) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  try {
    const result = await startCheckout(owner, body.planId, body.provider);
    return Response.json(result);
  } catch (error) {
    if (error instanceof PaymentError) {
      return Response.json(
        { error: error.code, message: error.message },
        { status: 400 },
      );
    }
    return Response.json(
      {
        error: "checkout_failed",
        message: error instanceof Error ? error.message : "Checkout failed",
      },
      { status: 500 },
    );
  }
}
