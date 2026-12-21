import { hash, verify } from '@node-rs/argon2';

/** Passwords are hashed with Argon2id (PRD: bcrypt or Argon2). */
export function hashPassword(password: string): Promise<string> {
  return hash(password, { algorithm: 2 /* Argon2id */ });
}

export function verifyPassword(hashed: string, password: string): Promise<boolean> {
  return verify(hashed, password);
}
