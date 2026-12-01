import { RelayError } from './errors.ts'

export function normalizePhone(input: string, defaultCountry = '55'): string {
  const raw = input.replace(/\D+/g, '')
  const international = raw.startsWith('00')
  const digits = international ? raw.slice(2) : raw
  const local =
    !international &&
    !input.trim().startsWith('+') &&
    (digits.length === 10 || digits.length === 11)
  if (local && digits.startsWith('0')) throw new RelayError('invalid-phone')
  const full = local ? `${defaultCountry}${digits}` : digits
  if (full.length < 11 || full.length > 15) throw new RelayError('invalid-phone')
  if (full.startsWith('0') || /^(\d)\1+$/.test(full)) throw new RelayError('invalid-phone')
  return full
}
