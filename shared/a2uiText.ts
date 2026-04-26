const markdownHeadingMarkerPattern = /^\s*#{1,6}\s+/;

export function headingString(value: string) {
  return value.replace(markdownHeadingMarkerPattern, '');
}
