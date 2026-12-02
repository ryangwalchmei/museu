export function isMaterialReferenceUri(value: string) {
  const uri = value.trim();
  if (!/^https?:\/\//i.test(uri) || uri.length > 2048 || /\s/.test(uri))
    return false;
  try {
    const url = new URL(uri);
    return (
      ["https:", "http:"].includes(url.protocol) &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
