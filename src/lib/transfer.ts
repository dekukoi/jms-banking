import { z } from "zod";

export const transferSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().max(100, "Use a shorter transfer note"),
  amount: z.string().trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter a dollar amount with up to two decimal places")
    .refine((amount) => Number(amount) > 0, "Enter an amount greater than zero"),
  senderBank: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/, "Select a source bank account"),
  sharableId: z.string().trim().min(8, "Enter the recipient's shareable ID").max(128),
});
