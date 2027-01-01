import { z } from 'zod';

export const SignUpSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(100, 'Name is too long'),
    email: z.email('Enter a valid email'),
    password: z.string().min(8, 'Password should be atleast 8 characters').max(72, 'Password too long')
});