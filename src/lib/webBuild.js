export function webBuild(html) {
  return [...html.matchAll(/\b(?:src|href)="(\/assets\/index-[\w-]+\.(?:js|css))"/g)]
    .map(([, asset]) => asset)
    .sort()
    .join(' ')
}
