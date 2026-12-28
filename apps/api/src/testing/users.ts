import { inject } from 'vitest';
import { client, createUser, deleteUser } from '../database/testing';

export const createSignedInUser = async () => {
  const user = await createUser();
  const { data, error } = await client(inject('supabase').anonKey).auth.signInWithPassword(user);
  if (error) throw error;
  const token = data.session.access_token;
  return { ...user, token, headers: { authorization: `Bearer ${token}` } };
};

export type SignedInUser = Awaited<ReturnType<typeof createSignedInUser>>;

export const createTwoUsers = async () => {
  const [owner, other] = await Promise.all([createSignedInUser(), createSignedInUser()]);
  return { owner, other };
};

export type UserPair = Awaited<ReturnType<typeof createTwoUsers>>;

export const deleteUsers = async ({ owner, other }: UserPair) => {
  await Promise.all([deleteUser(owner.id), deleteUser(other.id)]);
};
