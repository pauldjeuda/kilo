const T = {
  call: 'M7 3.5l3 1 1 4-2.2 1.7a12 12 0 0 0 5 5L15.5 13l4 1 1 3c0 2-1.5 3.5-3.5 3.5C10 20.5 3.5 14 3.5 7 3.5 5 5 3.5 7 3.500z', back: 'M19 12H5M11 6l-6 6 6 6', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L21 21',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z', bag: 'M5 8h14l1 13H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1', home: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 21c.6-4 3.7-6 7.5-6s6.9 2 7.5 6', bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4', filter: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.400zM8 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.400z',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', truck: 'M2 6h12v10H2zM14 10h4l4 3.5V16h-8zM6 14.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.400zM18 14.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.400z',
  cal: 'M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7', check: 'M5 12.5l4.5 4.5L19 7.5', trash: 'M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13', cam: 'M4 7.5h4l1.5-2.5h5L16 7.5h4V19H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6zM8.5 12l2.5 2.5 4.5-5',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', right: 'M9 5l7 7-7 7', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.900-.8z', phone: 'M6 3h12v18H6zM11 18h2', off: 'M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.5M19 12a10 10 0 0 0-5-2.8',
  galerie: 'M4 5h16v14H4zM8.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM4.5 17l5-4 3 2.500 3-3.500 4 4.500', scale: 'M4 20h16M12 20V9M5 4h14v5H5z', chart: 'M5 20V11M12 20V5M19 20v-6', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2', chat: 'M4 5h16v11H9l-5 4z', up: 'M12 19V5M6 11l6-6 6 6', gear: 'M4 7h16M4 12h16M4 17h16',
} as const;
export type NomIcone = keyof typeof T;
export function Ic({ n, t = 22, e = 1.9, plein = false }: { n: NomIcone; t?: number; e?: number; plein?: boolean }) {
  return <svg className="ic" width={t} height={t} viewBox="0 0 24 24" fill={plein ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={e} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={T[n]} /></svg>;
}
/** Le K de Kilo : une tige, et un ruban plié qui revient. */
export function Marque({ t = 42, fond = '#141416', k = '#FFFFFF' }: { t?: number; fond?: string | null; k?: string }) {
  return <svg className="ic" width={t} height={t} viewBox="0 0 100 100" role="img" aria-label="Kilo">{fond && <rect width="100" height="100" rx="28" fill={fond} />}<path d="M25 22h15v56H25z" fill={k} /><path d="M59 22h19L55.5 50H40z" fill="#FFC91F" /><path d="M40 50h15.5L78 78H59z" fill={k} /></svg>;
}
