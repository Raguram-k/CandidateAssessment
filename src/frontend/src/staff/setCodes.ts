// Set and question codes are made by the app: prefix + "S" + set number (Java set 1 = JS1), and
// set code + "Q" + question number (JS1Q1). Keep in step with SetCodes.cs on the server.
const PREFIXES: Record<string, string> = { JAVA: 'J', PY: 'P', JS: 'JSC', C: 'C', CPP: 'CPP', SQL: 'SQL', APT: 'APT' };

export const setPrefix = (sectionCode: string, languageCode?: string | null) =>
  PREFIXES[(languageCode || sectionCode).toUpperCase()] ?? (languageCode || sectionCode).toUpperCase();

export const setCodeFor = (sectionCode: string, languageCode: string | null | undefined, setNo: number) =>
  `${setPrefix(sectionCode, languageCode)}S${setNo}`;

export const questionCode = (setCode: string, questionNo: number) => `${setCode}Q${questionNo}`;

/** The next unused set number for this section/language, from the codes already in use. */
export function nextSetCode(sectionCode: string, languageCode: string | null | undefined, existing: string[]) {
  const prefix = setPrefix(sectionCode, languageCode);
  const used = existing
    .map((c) => /^([A-Z]+)S(\d+)$/i.exec(c))
    .filter((m): m is RegExpExecArray => !!m && m[1].toUpperCase() === prefix)
    .map((m) => Number(m[2]));
  return setCodeFor(sectionCode, languageCode, Math.max(0, ...used) + 1);
}
