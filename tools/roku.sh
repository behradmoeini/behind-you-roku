#!/bin/zsh
# Build Behind You! and put it on the Roku.
#   tools/roku.sh build     -> dist/behind.zip (the app: manifest, source, components, images, fonts, sounds)
#   tools/roku.sh install   -> builds, then installs it on the Roku in developer mode (ROKU_DEV_PASSWORD)
#   tools/roku.sh package   -> installs, then has the Roku sign it with the same key as Hengam and UBB
#                              (ROKU_SIGN_PASSWORD, else alphadl-tv/keystore): dist/BehindYou-<version>.pkg
#   tools/roku.sh test      -> runs the rules tests on this Mac
# ROKU_IP overrides the Roku's address.
set -e
cd "$(dirname "$0")/.."
ip=${ROKU_IP:-192.168.2.22}
auth=(--user "rokudev:$ROKU_DEV_PASSWORD" --digest)
build() {
  mkdir -p dist
  rm -f dist/behind.zip
  zip -qr -X dist/behind.zip manifest source components images fonts sounds data -x '.*' '*/.*'
  echo "dist/behind.zip ($(du -h dist/behind.zip | cut -f1))"
}
install() {
  build
  curl -s $auth -F "mysubmit=Install" -F "archive=@dist/behind.zip" "http://$ip/plugin_install" \
    | grep -o 'Install Success\|Identical to previous version\|Failed[^<]*' | head -1
}
case "$1" in
  build) build ;;
  install) install ;;
  package)
    install
    sign=${ROKU_SIGN_PASSWORD:-$(sed -n 's/^Password: *//p' ~/Documents/projects/alphadl-tv/keystore/roku-signing-key.txt 2>/dev/null | head -1)}
    [[ -n "$sign" ]] || { echo "set ROKU_SIGN_PASSWORD first"; exit 1; }
    ver=$(awk -F= '/^major_version/{a=$2} /^minor_version/{b=$2} /^build_version/{c=$2+0} END{print a"."b"."c}' manifest)
    page=$(curl -s $auth -F "mysubmit=Package" -F "app_name=BehindYou/$ver" -F "passwd=$sign" \
      -F "pkg_time=$(date +%s)000" "http://$ip/plugin_package")
    pkg=$(print -r -- "$page" | grep -o 'pkgs//*[A-Za-z0-9_]*\.pkg' | head -1)
    [[ -n "$pkg" ]] || { print -r -- "$page" | grep -o 'Failed[^<]*\|Invalid[^<]*' | head -1; exit 1; }
    curl -s $auth -o "dist/BehindYou-$ver.pkg" "http://$ip/$pkg"
    echo "dist/BehindYou-$ver.pkg" ;;
  *) echo "usage: $0 build|install|package|test" ;;
esac
