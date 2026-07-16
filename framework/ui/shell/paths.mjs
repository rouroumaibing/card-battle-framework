const __APP_ROOT__ = (() => {
  const currentUrl = new URL(import.meta.url);
  const pathname = currentUrl.pathname;
  const rootIndex = pathname.indexOf('/framework/ui/shell/');
  return pathname.substring(0, rootIndex);
})();

export function root(path) {
  if (!path.startsWith('/')) {
    path = '/' + path;
  }
  return __APP_ROOT__ + path;
}

export function framework(path) {
  return root('/framework/' + path);
}

export function game(gameName, path) {
  return root('/card-games/' + gameName + '/' + path);
}