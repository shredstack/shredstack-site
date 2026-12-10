/**
 * A small streaming RFC 4180 CSV parser: quoted fields, "" escapes, commas and newlines inside quotes,
 * \n or \r\n line ends. Chunks can split anywhere. Pure (no I/O), so builders and tests share it.
 */
export interface CsvParser {
  write(chunk: string): void;
  end(): void;
}

export function createCsvParser(onRecord: (fields: string[]) => void): CsvParser {
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  /** Saw a quote inside a quoted field: either the closing quote or the first half of "". */
  let quotePending = false;
  let sawAny = false;

  const endField = () => {
    record.push(field);
    field = "";
  };
  const endRecord = () => {
    endField();
    onRecord(record);
    record = [];
    sawAny = false;
  };

  return {
    write(chunk: string) {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        if (quotePending) {
          quotePending = false;
          if (ch === '"') {
            field += '"';
            continue;
          }
          inQuotes = false;
          // fall through: ch is the character after the closing quote
        }
        if (inQuotes) {
          if (ch === '"') quotePending = true;
          else field += ch;
          continue;
        }
        if (ch === '"' && field === "") {
          inQuotes = true;
          sawAny = true;
        } else if (ch === ",") {
          endField();
          sawAny = true;
        } else if (ch === "\n") {
          if (field.endsWith("\r")) field = field.slice(0, -1);
          endRecord();
        } else {
          field += ch;
          sawAny = true;
        }
      }
    },
    end() {
      if (quotePending) {
        quotePending = false;
        inQuotes = false;
      }
      if (inQuotes) throw new Error("CSV ended inside a quoted field");
      if (field.endsWith("\r")) field = field.slice(0, -1);
      if (sawAny || field !== "" || record.length > 0) endRecord();
    },
  };
}

/** Parse a whole CSV string into header-keyed records (convenience for tests and small files). */
export function parseCsvRecords(text: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  let header: string[] | null = null;
  const p = createCsvParser((fields) => {
    if (!header) header = fields;
    else out.push(Object.fromEntries(header.map((h, i) => [h, fields[i] ?? ""])));
  });
  p.write(text);
  p.end();
  return out;
}

/** Turns raw field arrays into header-keyed records as they stream. */
export function recordsFrom(onRecord: (rec: Record<string, string>) => void): (fields: string[]) => void {
  let header: string[] | null = null;
  return (fields) => {
    if (!header) {
      header = fields.map((h, i) => (i === 0 ? h.replace(/^﻿/, "") : h));
      return;
    }
    const rec: Record<string, string> = {};
    for (let i = 0; i < header.length; i++) rec[header[i]] = fields[i] ?? "";
    onRecord(rec);
  };
}
