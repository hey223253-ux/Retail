import { customers } from "@/lib/services/mockData";
import { withSimulation } from "@/lib/services/simulate";
import type { Customer, SimulationOptions } from "@/lib/services/types";

export type CustomerSummary = Pick<
  Customer,
  "id" | "firstName" | "lastName" | "email" | "phone" | "loyalty" | "preferences" | "demographics"
>;

export const listCustomers = async (options?: SimulationOptions): Promise<CustomerSummary[]> =>
  withSimulation(options, async () => customers);

export const getCustomerById = async (
  id: string,
  options?: SimulationOptions
): Promise<Customer | null> =>
  withSimulation(options, async () => customers.find((c) => c.id === id) ?? null);

export const getCustomerByEmail = async (
  email: string,
  options?: SimulationOptions
): Promise<Customer | null> =>
  withSimulation(options, async () => customers.find((c) => c.email.toLowerCase() === email.toLowerCase()) ?? null);
