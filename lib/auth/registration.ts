import "server-only";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
export { validateRegistrationInput } from "@/lib/auth/registration-validation";

export async function createRegisteredUser(email: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    return await prisma.user.create({ data: { email, passwordHash }, select: { id: true, email: true } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
