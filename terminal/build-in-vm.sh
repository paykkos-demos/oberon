#!/bin/bash
# Runs inside the virtual machine. Builds WezTerm from /source for the named platforms.
# Usage: build-in-vm.sh <rust version> <output folder> <platform>...
set -eu -o pipefail
rust=$1 output=$2
shift 2

if [ ! -x ~/.cargo/bin/rustup ]; then
  url=https://static.rust-lang.org/rustup/dist/aarch64-unknown-linux-gnu/rustup-init
  curl -sSfL "$url" -o /tmp/rustup-init
  echo "$(curl -sSfL "$url.sha256" | cut -d' ' -f1)  /tmp/rustup-init" | sha256sum --check --quiet
  chmod +x /tmp/rustup-init
  /tmp/rustup-init -y --no-modify-path --profile minimal --default-toolchain "$rust"
fi
export PATH="$HOME/.cargo/bin:$PATH"
git config --global --replace-all safe.directory '*'

# The x64 libraries for Linux are next to the ARM ones.
export CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER=x86_64-linux-gnu-gcc
export PKG_CONFIG_ALLOW_CROSS_x86_64_unknown_linux_gnu=1
export PKG_CONFIG_LIBDIR_x86_64_unknown_linux_gnu=/usr/lib/x86_64-linux-gnu/pkgconfig:/usr/share/pkgconfig

# libssh2 asks for OpenSSL under the file names of Microsoft's compiler. OpenSSL is linked anyway,
# so empty libraries with these names are enough.
mkdir -p ~/windows-libraries
for name in libssl libcrypto; do
  [ -e ~/"windows-libraries/lib$name.a" ] || x86_64-w64-mingw32-ar rcs ~/"windows-libraries/lib$name.a"
done
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_RUSTFLAGS="-L native=$HOME/windows-libraries"

# libssh leaves out its locks for Windows when it is not built on Windows.
compile_windows_locks() {
  cargo "+$rust" fetch --locked --manifest-path /source/Cargo.toml --target x86_64-pc-windows-gnu
  local libssh
  libssh=$(ls -d ~/.cargo/registry/src/*/libssh-rs-sys-*/vendored | head -n 1)
  # The locks include these generated files, but use nothing from them.
  mkdir -p ~/windows-libraries/libssh
  touch ~/windows-libraries/config.h ~/windows-libraries/libssh/libssh_version.h
  x86_64-w64-mingw32-gcc -O2 -c "$libssh/src/threads/winlocks.c" -o ~/windows-libraries/winlocks.o \
    -I ~/windows-libraries -I "$libssh/include"
}

build() {
  local platform=$1 triple program=wezterm-gui strip=strip linker_options=()
  case $platform in
    linux-arm64) triple=aarch64-unknown-linux-gnu ;;
    linux-x64) triple=x86_64-unknown-linux-gnu strip=x86_64-linux-gnu-strip ;;
    windows) triple=x86_64-pc-windows-gnu program=wezterm-gui.exe strip=x86_64-w64-mingw32-strip ;;
  esac
  rustup target add --toolchain "$rust" "$triple"
  if [ "$platform" = windows ]; then
    compile_windows_locks
    linker_options=(-C "link-arg=$HOME/windows-libraries/winlocks.o")
  fi
  # Each platform has its own folder, so that they can build at the same time.
  cargo "+$rust" rustc --locked --release -p wezterm-gui --bin wezterm-gui --jobs 4 \
    --manifest-path /source/Cargo.toml --target "$triple" --target-dir ~/"target-$platform" \
    -- "${linker_options[@]}"
  mkdir -p "$output/$platform"
  "$strip" -o "$output/$platform/wezterm-gui" ~/"target-$platform/$triple/release/$program"
}

builds=()
for platform in "$@"; do
  build "$platform" > ~/"build-$platform.log" 2>&1 &
  builds+=("$!:$platform")
done
failed=0
for each in "${builds[@]}"; do
  if wait "${each%%:*}"; then
    echo "Built ${each#*:}"
  else
    echo "Building ${each#*:} failed:"
    grep -A 20 -E '^error|undefined reference' ~/"build-${each#*:}.log" | grep -v drectve | tail -n 60
    failed=1
  fi
done
exit $failed
