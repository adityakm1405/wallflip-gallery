export interface StableUpdateCheck {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  installerUrl: string | null;
}

interface GitHubReleaseResponse {
  tag_name: string;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets?: Array<{ name: string; browser_download_url: string }>;
}

const RELEASE_API = "https://api.github.com/repos/adityakm1405/wallflip-gallery/releases/latest";
const RELEASE_PAGE_PREFIX = "https://github.com/adityakm1405/wallflip-gallery/releases/tag/";
const INSTALLER_PREFIX = "https://github.com/adityakm1405/wallflip-gallery/releases/download/";

function versionParts(value: string): [number, number, number] | null {
  const match = value.trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareVersions(left: string, right: string): number | null {
  const a = versionParts(left);
  const b = versionParts(right);
  if (!a || !b) return null;
  for (let index = 0; index < 3; index++) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

/** Checks only the latest non-draft, non-prerelease GitHub release. */
export async function checkLatestStableUpdate(currentVersion: string): Promise<StableUpdateCheck> {
  const response = await fetch(RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(response.status === 404
      ? "No stable GitHub release is available yet."
      : `GitHub update check failed (HTTP ${response.status}).`);
  }

  const release = await response.json() as GitHubReleaseResponse;
  if (release.draft || release.prerelease) {
    throw new Error("GitHub did not return a stable release.");
  }
  if (!release.html_url.startsWith(RELEASE_PAGE_PREFIX)) {
    throw new Error("GitHub returned an unexpected release page URL.");
  }

  const latestVersion = release.tag_name.replace(/^v/i, "");
  const comparison = compareVersions(latestVersion, currentVersion);
  if (comparison === null) {
    throw new Error("Could not compare the installed and GitHub release versions.");
  }

  const installer = release.assets?.find((asset) =>
    /^WallFlip_\d+\.\d+\.\d+_x64-setup\.exe$/i.test(asset.name)
  );
  const installerUrl = installer?.browser_download_url ?? null;
  if (installerUrl && !installerUrl.startsWith(INSTALLER_PREFIX)) {
    throw new Error("GitHub returned an unexpected installer URL.");
  }

  return {
    currentVersion,
    latestVersion,
    updateAvailable: comparison > 0,
    releaseUrl: release.html_url,
    installerUrl,
  };
}
