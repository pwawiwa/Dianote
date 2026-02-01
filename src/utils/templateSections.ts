/**
 * Extract section names from a template (## or ### headings) for the recording guide.
 */
export function extractSectionNamesFromTemplate(template: string): string[] {
  const names: string[] = [];
  const regex = /^#{2,3}\s+(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(template)) !== null) {
    const name = m[1].trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Extract {{section:Name}} placeholder names from template (for filling).
 */
export function extractSectionPlaceholdersFromTemplate(template: string): string[] {
  const regex = /\{\{\s*section\s*:\s*([^}]+)\s*\}\}/gi;
  const names: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(template)) !== null) {
    const name = m[1].trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Fill template by replacing the content under each ## or ### heading
 * with the matching value from sectionContent. No {{section:...}} needed.
 */
export function fillTemplateByHeadings(
  template: string,
  sectionContent: Record<string, string>
): string {
  const lines = template.split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (headingMatch) {
      const sectionName = headingMatch[1].trim();
      out.push(line);
      i++;
      const contentLines: string[] = [];
      while (i < lines.length && !/^#{2,3}\s+/.test(lines[i])) {
        contentLines.push(lines[i]);
        i++;
      }
      const replacement = sectionContent[sectionName];
      if (replacement !== undefined && replacement.trim() !== '') {
        out.push(replacement.trim());
      } else {
        out.push(...contentLines);
      }
      continue;
    }
    out.push(line);
    i++;
  }

  return out.join('\n');
}
