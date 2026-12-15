import { enforceRateLimit } from "@/lib/security/rate-limit";
import { failure, json, readMutation, RequestError } from "@/lib/http";
import { mutateFinance, financeIdentity } from "@/features/finance/service";
import { FinanceError } from "@/features/finance/domain";
import { Prisma } from "@/generated/prisma/client";

export async function POST(request: Request) {
  try {
    const profile=await financeIdentity(); const input=await readMutation(request); await enforceRateLimit("account:write",profile.id,120,60);
    return json(await mutateFinance(input));
  } catch (error) {
    if (error instanceof FinanceError) return failure(new RequestError(error.message, error.status, error.fields));
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return failure(new RequestError("That name already exists. Choose another name or restore the archived category.", 409));
    return failure(error);
  }
}
