/** Starts a file download without leaving the page. Runs in the browser only. */
export function startDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener';
  if (filename !== '') {
    link.download = filename;
  }
  document.body.append(link);
  link.click();
  link.remove();
}
