import { z } from 'zod';

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});
export type SignInInput = z.infer<typeof signInSchema>;
