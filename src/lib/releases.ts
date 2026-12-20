export function getReleasesConfig() {
  const githubBase = (
    process.env.NEXT_PUBLIC_GITHUB_URL || 'https://github.com/iam0din6-art/AnimeLoft-Release'
  )
    .trim()
    .replace(/\/+$/, '');

  const customReleases = (process.env.NEXT_PUBLIC_RELEASES_URL || '')
    .trim()
    .replace(/\/+$/, '');

  const base = customReleases || githubBase;
  const isGithubRepo = /^https?:\/\/(www\.)?github\.com\/[^/]+\/[^/]+$/i.test(base);

  const releasesUrl = isGithubRepo ? `${base}/releases` : base;
  const downloadBase = isGithubRepo ? `${base}/releases/latest/download` : base;

  return {
    githubBase,
    releasesUrl,
    downloadBase,
    downloads: {
      releasesUrl,
      apk: `${downloadBase}/AnimeLoft-Universal-Mobile-TV.apk`,
      winSetup: `${downloadBase}/AnimeLoft-Windows-Setup.exe`,
      winPortable: `${downloadBase}/AnimeLoft-Windows-Portable.exe`,
      linuxAppImage: `${downloadBase}/AnimeLoft-Linux.AppImage`,
      linuxDeb: `${downloadBase}/AnimeLoft-Linux.deb`,
      macDmg: `${downloadBase}/AnimeLoft-macOS.dmg`
    }
  };
}
