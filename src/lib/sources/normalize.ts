/** Normalisation d'un titre pour rapprocher le même film/série entre sites. */
export function normTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\((?:19|20)\d{2}\)/g, " ")
    .replace(/\b(vostfr|vf|vf1|vf2|multi|streaming|saison\s*\d+|season\s*\d+|film)\b/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|le|la|les|l|un|une|des|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function yearFrom(value: string): number | undefined {
  const m = /\b(19[5-9]\d|20\d{2})\b/.exec(value);
  return m ? Number(m[1]) : undefined;
}
