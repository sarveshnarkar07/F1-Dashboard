#!/bin/sh
# Install the opentunnel CLI on Linux/macOS without piping a remote script to sh.
# Downloads the release tarball + SHA256SUMS, verifies, then installs to ~/.local/bin.
set -eu

repo="anomalyco/opentunnel"
case "$(uname -s)" in
    Linux) os="linux" ;;
    Darwin) os="darwin" ;;
    *) echo "unsupported OS: $(uname -s)" >&2; exit 1 ;;
esac
case "$(uname -m)" in
    x86_64 | amd64) arch="x64" ;;
    arm64 | aarch64) arch="arm64" ;;
    *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;;
esac

base="https://github.com/$repo/releases/latest/download"
file="opentunnel-$os-$arch.tar.gz"
dir="${OPENTUNNEL_INSTALL:-$HOME/.local/bin}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading $file ..."
curl -fsSL -o "$tmp/$file" "$base/$file"
curl -fsSL -o "$tmp/SHA256SUMS" "$base/SHA256SUMS"

expected="$(awk -v f="$file" '$2 == f { print $1 }' "$tmp/SHA256SUMS")"
actual="$(sha256sum "$tmp/$file" | cut -d ' ' -f 1)"
if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
    echo "checksum verification failed" >&2
    exit 1
fi
echo "checksum ok: $actual"

tar -xzf "$tmp/$file" -C "$tmp" opentunnel
mkdir -p "$dir"
mv "$tmp/opentunnel" "$dir/opentunnel"
chmod 755 "$dir/opentunnel"

echo "installed: $("$dir/opentunnel" --version)"
echo "bin: $dir/opentunnel"
