// Write a text-only PDF with byte-accurate cross references and standard Helvetica.
// The review artifact remains intact in PostgreSQL with its original Unicode text.
export function reviewPdf(text: string) {
  const lines = text.split('\n').flatMap(line => line.length ? line.match(/.{1,82}/gu) ?? [''] : ['']);
  const objects: string[] = [];
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / 47)) }, (_, index) => 4 + index * 2);
  objects.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const encode = (line: string) => [...line].map(character => {
    const value = character.codePointAt(0) ?? 32;
    return (value >= 32 && value <= 255 ? value : 63).toString(16).padStart(2, '0');
  }).join('');
  for (const [index, id] of pages.entries()) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`);
    const stream = `BT /F1 11 Tf 14 TL 48 744 Td\n${lines.slice(index * 47, (index + 1) * 47).map(line => `<${encode(line)}> Tj T*`).join('\n')}\nET`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  let document = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const start = document.length;
    document += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return start;
  });
  const xref = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(document, 'ascii');
}
