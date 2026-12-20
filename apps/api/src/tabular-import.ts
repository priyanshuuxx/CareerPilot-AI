// A bounded parser for comma-separated records with quoted cells, embedded
// newlines, escaped quotes, and CRLF or LF record separators.
export function parseListingCsv(input: string) {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  const addCell = () => {
    row.push(cell.trim());
    if (row.length > 16) throw Error('A CSV row has too many columns');
    cell = '';
    closed = false;
  };
  const addRow = () => {
    addCell();
    if (row.some(Boolean)) records.push(row);
    if (records.length > 101) throw Error('Import up to 100 listings per CSV');
    row = [];
  };
  const text = input.replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else cell += char;
    } else if (char === ',' || char === '\r' || char === '\n') {
      if (char === ',') addCell();
      else {
        if (char === '\r' && text[index + 1] === '\n') index++;
        addRow();
      }
    } else if (char === '"' && cell === '' && !closed) quoted = true;
    else if (char === '"' || (closed && char.trim())) throw Error('Invalid CSV quotation');
    else if (!closed) cell += char;
  }
  if (quoted) throw Error('Unclosed quoted CSV field');
  addRow();
  const [header = [], ...items] = records;
  const columns = header.map(value => value.toLowerCase());
  if (new Set(columns).size !== columns.length || !['title', 'company', 'description'].every(key => columns.includes(key))) {
    throw Error('Include unique title, company, and description headers. Optional columns are location and url.');
  }
  return items.map((line, index) => {
    if (line.length !== columns.length) throw Error(`CSV listing ${index + 1} has the wrong number of columns`);
    return Object.fromEntries(columns.map((key, column) => [key, line[column]]));
  });
}
