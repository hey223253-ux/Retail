import { NextResponse, type NextRequest } from "next/server";
import { getCustomerByEmail, getCustomerById, listCustomers } from "@/lib/services/customerService";
import { getSimulationOptions, jsonError, jsonOk } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const email = url.searchParams.get("email");

    const sim = getSimulationOptions(request);

    if (id) {
      const customer = await getCustomerById(id, sim);
      return jsonOk({ customer }, { found: Boolean(customer) });
    }

    if (email) {
      const customer = await getCustomerByEmail(email, sim);
      return jsonOk({ customer }, { found: Boolean(customer) });
    }

    const customers = await listCustomers(sim);
    return jsonOk({ customers }, { count: customers.length });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });
