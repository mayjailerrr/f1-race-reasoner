const NATIONALITY_CODES: Record<string, string> = {
  American: 'US',
  Argentine: 'AR',
  Australian: 'AU',
  Austrian: 'AT',
  Belgian: 'BE',
  Brazilian: 'BR',
  British: 'GB',
  Canadian: 'CA',
  Chinese: 'CN',
  Danish: 'DK',
  Dutch: 'NL',
  Finnish: 'FI',
  French: 'FR',
  German: 'DE',
  Italian: 'IT',
  Japanese: 'JP',
  Mexican: 'MX',
  Monegasque: 'MC',
  Monégasque: 'MC',
  'New Zealander': 'NZ',
  Polish: 'PL',
  Portuguese: 'PT',
  Spanish: 'ES',
  Swedish: 'SE',
  Swiss: 'CH',
  Thai: 'TH',
  'United States': 'US',
}

export function nationalityCode(nationality: string | null | undefined): string {
  if (!nationality) {
    return ''
  }

  return NATIONALITY_CODES[nationality.trim()] ?? ''
}

export function countryFlag(countryCode: string | null | undefined): string {
  const code = countryCode?.trim().toUpperCase() ?? ''

  if (!/^[A-Z]{2}$/.test(code)) {
    return ''
  }

  return Array.from(code)
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join('')
}
