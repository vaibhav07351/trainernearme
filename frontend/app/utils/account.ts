import type { PublicUser } from '../types/auth';

/** A client who trains on their own: they have a record, but no coach. */
export function trainsSolo(user: Pick<PublicUser, 'role' | 'trainee_id' | 'trainer_id'> | null): boolean {
  return user?.role === 'client' && !!user.trainee_id && !user.trainer_id;
}
