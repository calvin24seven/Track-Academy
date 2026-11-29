// Shared by the public form and the urn-submit Edge Function. No browser storage.
export type UrnPayload = Record<string, unknown>;
export type ValidationResult = { ok: true; value: Record<string, string> } | { ok: false; errors: Record<string, string> };

const name = /^[\p{L}][\p{L} '\-]{0,59}$/u;
const ukPostcode = /^(GIR\s?0AA|(?:[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}))$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phone = /^\+44[1-9]\d{8,9}$/;

export function normaliseUkPhone(input: string): string | null {
  const compact = input.replace(/[\s().-]/g, '');
  const result = compact.startsWith('0') ? `+44${compact.slice(1)}` : compact.startsWith('44') ? `+${compact}` : compact;
  return phone.test(result) ? result : null;
}

export function validateUrnPayload(input: unknown, options: Record<string, string[]>): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: { form: 'Invalid submission' } };
  const raw = input as UrnPayload;
  const value: Record<string, string> = {};
  const fields = ['submitted_by','urn_answer','other_club','existing_urn','ea_registered_name','ea_registered_dob','club_name',
    'title','first_name','last_name','date_of_birth','sex_at_birth','athletic_status','postcode','house','address_line1',
    'address_line2','address_line3','town','phone','email','guardian_name','guardian_relationship','guardian_phone','guardian_email',
    'young_phone','young_email'];
  for (const field of fields) {
    const entry = raw[field];
    if (entry != null && typeof entry !== 'string') errors[field] = 'Invalid value';
    value[field] = typeof entry === 'string' ? entry.trim() : '';
    if (value[field].length > 254) errors[field] = 'Too long';
  }
  for (const field of ['first_name','last_name']) if (!name.test(value[field])) errors[field] = 'Enter a valid name';
  for (const field of ['title','sex_at_birth','athletic_status']) if (!options[field]?.includes(value[field])) errors[field] = 'Choose an option';
  if (!['adult_athlete','young_athlete','guardian'].includes(value.submitted_by)) errors.submitted_by = 'Choose who is applying';
  if (!['yes','no','unsure'].includes(value.urn_answer)) errors.urn_answer = 'Choose an answer';
  if (!['no','first_claim','second_claim'].includes(value.other_club)) errors.other_club = 'Choose an answer';
  if (value.urn_answer === 'yes' && !value.ea_registered_name) errors.ea_registered_name = 'Enter the EA registered name';
  if (value.urn_answer === 'yes' && !value.ea_registered_dob) errors.ea_registered_dob = 'Enter the EA registered date of birth';
  if (value.existing_urn && !/^\d{6,12}$/.test(value.existing_urn)) errors.existing_urn = 'Enter a valid URN';
  if (value.other_club !== 'no' && !value.club_name) errors.club_name = 'Enter the club name';
  const dob = new Date(`${value.date_of_birth}T00:00:00Z`);
  const today = new Date();
  const age = today.getUTCFullYear() - dob.getUTCFullYear() - (today.getUTCMonth() < dob.getUTCMonth() ||
    (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate()) ? 1 : 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date_of_birth) || Number.isNaN(dob.valueOf()) ||
    dob.toISOString().slice(0,10) !== value.date_of_birth || age < 4 || age > 100) errors.date_of_birth = 'Enter a valid date of birth';
  if (!ukPostcode.test(value.postcode)) errors.postcode = 'Enter a UK postcode';
  for (const field of ['house','address_line1','town']) if (!value[field] || value[field].length > 120) errors[field] = 'Enter this address field';
  for (const field of ['phone','guardian_phone','young_phone']) if (value[field]) {
    const formatted = normaliseUkPhone(value[field]);
    if (formatted) value[field] = formatted; else errors[field] = 'Enter a UK telephone number';
  }
  if (!value.phone) errors.phone = 'Enter a telephone number';
  for (const field of ['email','guardian_email','young_email']) if (value[field]) {
    if (!email.test(value[field])) errors[field] = 'Enter a valid email';
    value[field] = value[field].toLowerCase();
  }
  if (!value.email) errors.email = 'Enter an email address';
  if (age < 18 && !errors.date_of_birth) {
    for (const field of ['guardian_name','guardian_relationship','guardian_phone','guardian_email']) if (!value[field]) errors[field] = 'Guardian details required';
    if (value.guardian_name && !name.test(value.guardian_name)) errors.guardian_name = 'Enter a valid name';
  }
  if (age < 16 && value.submitted_by !== 'guardian') errors.submitted_by = 'A parent or guardian must submit';
  if (age >= 18 && value.submitted_by !== 'adult_athlete') errors.submitted_by = 'Choose adult athlete';
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
