import type { Trainee, TraineeInput } from '../types/trainee';
import { parseLocalDate, todayLocal } from './date';

/** A client record as typed in the form. */
export type TraineeFormValues = {
  name: string;
  phone_number: string;
  dob: string;
  gender: string;
  profession: string;
  height: string;
  start_date: string;
  membership_type: string;
  emergency_contact: string;
  goals: string;
  notes: string;
  active_supplements: string;
  active_status: boolean;
  image_url: string;
  activities: string[];
};

export type TraineeFormErrors = Partial<Record<keyof TraineeFormValues, string>>;

export function toForm(t?: Trainee): TraineeFormValues {
  return {
    name: t?.name ?? '',
    phone_number: t?.phone_number ?? '',
    dob: t?.dob ?? '',
    gender: t?.gender ?? '',
    profession: t?.profession ?? '',
    height: t?.height ? String(t.height) : '',
    start_date: t?.start_date ?? todayLocal(),
    membership_type: t?.membership_type ?? '',
    emergency_contact: t?.emergency_contact ?? '',
    goals: t?.goals ?? '',
    notes: t?.notes ?? '',
    active_supplements: t?.active_supplements ?? '',
    active_status: t?.active_status ?? true,
    image_url: t?.image_url ?? '',
    activities: t?.activities ?? ['gym'],
  };
}

export function validateTrainee(f: TraineeFormValues): TraineeFormErrors {
  const errors: TraineeFormErrors = {};
  if (!f.name.trim()) errors.name = 'Name is required';
  if (f.phone_number.trim() && !/^\+?[0-9 ]{7,15}$/.test(f.phone_number.trim())) errors.phone_number = 'Enter a valid phone number';
  const h = Number(f.height);
  if (f.height.trim() && (!Number.isFinite(h) || h < 50 || h > 250)) errors.height = 'Height in cm, between 50 and 250';
  if (f.start_date.trim() && !parseLocalDate(f.start_date.trim())) errors.start_date = 'Pick a start date';
  return errors;
}

/** The fields to send: everything for a new client, only changed fields when editing. */
export function toInput(f: TraineeFormValues, original?: TraineeFormValues): TraineeInput {
  const full: TraineeInput = {
    name: f.name.trim(),
    phone_number: f.phone_number.trim(),
    dob: f.dob.trim(),
    gender: f.gender,
    profession: f.profession.trim(),
    height: f.height.trim() ? Number(f.height) : 0,
    start_date: f.start_date.trim(),
    membership_type: f.membership_type.trim(),
    emergency_contact: f.emergency_contact.trim(),
    goals: f.goals.trim(),
    notes: f.notes.trim(),
    active_supplements: f.active_supplements.trim(),
    active_status: f.active_status,
    image_url: f.image_url,
    activities: f.activities,
  };
  if (!original) return full;
  const before = toInput(original);
  const changed = Object.fromEntries(
    Object.entries(full).filter(([k, v]) => k !== 'activities' && before[k as keyof TraineeInput] !== v)
  ) as TraineeInput;
  // Arrays never compare equal by reference; send activities only when the selection changed.
  if (f.activities.join(',') !== original.activities.join(',')) changed.activities = f.activities;
  return changed;
}
