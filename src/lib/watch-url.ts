export function watchUrlForEpisode(currentUrl: string, episode: number): string {
  if (!Number.isInteger(episode) || episode < 1) {
    throw new RangeError('Episode must be a positive integer');
  }

  const url = new URL(currentUrl);
  if (episode === 1) {
    url.searchParams.delete('ep');
  } else {
    url.searchParams.set('ep', String(episode));
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
