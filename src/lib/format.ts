/** Nombres à la française, sans zéros inutiles : « 21,5 », « 20 ». */
export function formatNumber(n: number, maximumFractionDigits = 2): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits });
}

/** Montant en euros, toujours deux décimales : « 1 250,00 € ». */
export function formatEuro(n: number): string {
  return `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}
