import { NextResponse } from "next/server";
import { createRegisteredUser, validateRegistrationInput } from "@/lib/auth/registration";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";

const REGISTER_RATE_LIMIT = 5;
const REGISTER_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

type RegisterBody = {
  email?: string;
  password?: string;
  confirmPassword?: string;
  acceptTerms?: boolean;
};

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit({
      type: "register",
      key: getClientIp(request),
      limit: REGISTER_RATE_LIMIT,
      windowMs: REGISTER_RATE_LIMIT_WINDOW_MS,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Demasiados intentos de registro desde esta conexion. Proba de nuevo mas tarde.",
        },
        { status: 429 },
      );
    }

    let body: RegisterBody;

    try {
      body = (await request.json()) as RegisterBody;
    } catch {
      return NextResponse.json(
        { error: "El pedido no tiene un formato valido." },
        { status: 400 },
      );
    }

    const validation = validateRegistrationInput(body);
    if (!validation.valid) return NextResponse.json({ error: validation.message }, { status: 400 });
    const user = await createRegisteredUser(validation.email, validation.password);
    if (!user) return NextResponse.json({ error: "Ya existe una cuenta con ese email." }, { status: 409 });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Register API: no pudimos crear la cuenta.", { name: error instanceof Error ? error.name : "unknown" });

    return NextResponse.json(
      { error: "No pudimos crear la cuenta. Intenta de nuevo." },
      { status: 500 },
    );
  }
}
